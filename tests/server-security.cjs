const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..');
const actualRequire = createRequire(path.join(root, 'server.cjs'));
const express = actualRequire('express');
let server, origin;
const mutations = [];
const authorization = 'Basic ' + Buffer.from('admin:dummy-test-password').toString('base64');

before(async () => {
  let ready;
  const listening = new Promise((resolve) => {
    ready = resolve;
  });
  function fixtureExpress() {
    const app = express();
    app.listen = (_port, _host, callback) => {
      server = require('node:http')
        .createServer(app)
        .listen(0, '127.0.0.1', () => {
          origin = 'http://127.0.0.1:' + server.address().port;
          callback();
          ready();
        });
      return server;
    };
    return app;
  }
  fixtureExpress.urlencoded = express.urlencoded;
  fixtureExpress.static = express.static;
  class Pool {
    async query(sql, values) {
      if (/^(INSERT INTO prices|UPDATE articles SET visible)/.test(sql)) mutations.push({ sql, values });
      return { rows: [], rowCount: 0 };
    }
    async end() {}
  }
  const substitutes = {
    express: fixtureExpress,
    dotenv: { config() {} },
    pg: { Pool },
    'rss-parser': class {
      async parseURL() {
        return { items: [] };
      }
      async parseString() {
        return { items: [] };
      }
    },
    './schema.cjs': { async ensureAll() {} },
    './price-adapter.cjs': { async start() {} },
    './regional-adapter.cjs': { async start() {} },
    './safe-fetch.cjs': {
      async fetchText() {
        return '<rss version="2.0"><channel/></rss>';
      }
    }
  };
  const context = vm.createContext({
    require: (name) => substitutes[name] || actualRequire(name),
    __dirname: root,
    Buffer,
    URL,
    Date,
    console: { log() {}, error() {} },
    process: {
      env: { ADMIN_PASSWORD: 'dummy-test-password', NODE_ENV: 'test' },
      on() {},
      exit(code) {
        throw Error('unexpected exit ' + code);
      }
    },
    setInterval() {
      return { unref() {} };
    },
    setTimeout
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'server.cjs'), 'utf8'), context, { filename: 'server.cjs' });
  await listening;
});
after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
});

for (const route of ['/internal', '/INTERNAL', '/Internal/price']) {
  test('admin authentication and cache policy: ' + route, async () => {
    const response = await fetch(origin + route);
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.match(response.headers.get('www-authenticate'), /^Basic /);
  });
}
test('missing or unsupported form body is denied before mutation', async () => {
  for (const headers of [{}, { 'content-type': 'application/json' }]) {
    const response = await fetch(origin + '/internal/article', { method: 'POST', headers: { authorization, ...headers } });
    assert.equal(response.status, 403);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
  assert.equal(mutations.length, 0);
});
test('CSRF validation precedes SQL mutation and accepts a current form token', async () => {
  const panel = await fetch(origin + '/internal', { headers: { authorization } });
  assert.equal(panel.status, 200);
  const token = (await panel.text()).match(/name="csrf" value="([a-f0-9]{64})"/)[1];
  for (const csrf of ['', 'incorrect-token']) {
    const response = await fetch(origin + '/internal/article', {
      method: 'POST',
      headers: { authorization },
      body: new URLSearchParams({ csrf, id: '1', visible: 'false' })
    });
    assert.equal(response.status, 403);
  }
  assert.equal(mutations.length, 0);
  const response = await fetch(origin + '/internal/article', {
    method: 'POST',
    redirect: 'manual',
    headers: { authorization },
    body: new URLSearchParams({ csrf: token, id: '1', visible: 'false' })
  });
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(mutations.length, 1);
  assert.equal(mutations[0].sql, 'UPDATE articles SET visible=$1 WHERE id=$2');
  assert.deepEqual(Array.from(mutations[0].values), [false, '1']);
});
test('oversized admin form retains private response policy', async () => {
  const response = await fetch(origin + '/internal/price', {
    method: 'POST',
    headers: { authorization, 'content-type': 'application/x-www-form-urlencoded' },
    body: 'region=' + 'a'.repeat(25000)
  });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(mutations.length, 1);
});
test('repository secrets and backups are not static files', async () => {
  for (const route of ['/.env', '/postgres.env', '/backups/portal.dump', '/assets/.env', '/assets/../postgres.env']) {
    assert.equal((await fetch(origin + route)).status, 404);
  }
});
