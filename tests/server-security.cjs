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
    async connect() { return { query: this.query.bind(this), release() {} }; }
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

test('malformed article IDs return 404 without integer overflow', async () => {
  assert.equal((await fetch(origin + '/berita/artikel/99999999999999/x')).status, 404);
});
test('admin price validates evidence, unit, date, and uses idempotent upsert', async () => {
  const panel = await fetch(origin + '/internal', { headers: { authorization } });
  const csrf = (await panel.text()).match(/name="csrf" value="([a-f0-9]{64})"/)[1];
  const body = { csrf, commodity:'telur', price:'25000', unit:'kg', region:'Fixture', price_type:'konsumen', source_name:'Fixture', source_url:'https://example.com/price', observed_at:'2020-01-01' };
  const before = mutations.length;
  for (const patch of [{ unit:'ekor' }, { source_url:'https://' }, { observed_at:'2020-02-31' }, { price:'0.001' }]) {
    const response = await fetch(origin+'/internal/price', {method:'POST',headers:{authorization},body:new URLSearchParams({...body,...patch}),redirect:'manual'});
    assert.equal(response.status,400);
  }
  assert.equal(mutations.length,before);
  const response = await fetch(origin+'/internal/price', {method:'POST',headers:{authorization},body:new URLSearchParams(body),redirect:'manual'});
  assert.equal(response.status,303);
  assert.match(mutations.at(-1).sql,/ON CONFLICT.*observed_at/);
});
test('error pages are noindex and keep their own canonical URL', async () => {
  for (const route of ['/halaman-tidak-ada', '/panduan/broiler/tidak-ada', '/panduan/kategori-salah']) {
    const response = await fetch(origin + route);
    const html = await response.text();
    assert.equal(response.status, 404);
    assert.match(html, /<meta name="robots" content="noindex,follow">/);
    assert.ok(html.includes('<link rel="canonical" href="https://unggas.net' + route + '">'), route);
  }
});
test('legacy /harga/riwayat canonicalizes to /harga and is noindex', async () => {
  const response = await fetch(origin + '/harga/riwayat');
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.ok(html.includes('<link rel="canonical" href="https://unggas.net/harga">'));
  assert.match(html, /<meta name="robots" content="noindex,follow">/);
});
test('international price index degrades gracefully without stored series', async () => {
  assert.equal((await fetch(origin + '/harga/internasional')).status, 200);
});
test('RSS declares language and a public cache policy', async () => {
  const response = await fetch(origin + '/rss.xml');
  const body = await response.text();
  assert.equal(response.headers.get('cache-control'), 'public, max-age=600, must-revalidate');
  assert.match(body, /<language>id<\/language>/);
});
