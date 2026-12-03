const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const script = fs.readFileSync(path.join(__dirname, '../scripts/fonts.cjs'), 'utf8');

async function run(css, failAt = -1) {
  const writes = new Map();
  const errors = [];
  let downloads = 0;
  const dependencies = {
    fs: {
      readFileSync(name) {
        assert.equal(name, 'public/style.css');
        return '@import url("old-fonts.css");\nbody { color: black; }';
      },
      writeFileSync(name, content) {
        writes.set(name, content);
      }
    },
    '../safe-fetch.cjs': {
      async fetchText(_url, options) {
        assert.deepEqual(Array.from(options.allowedHosts), ['fonts.googleapis.com']);
        assert.equal(options.maxBytes, 128 * 1024);
        return css;
      },
      async fetchBytes(_url, options) {
        assert.deepEqual(Array.from(options.allowedHosts), ['fonts.gstatic.com']);
        if (downloads++ === failAt) throw Error('font download rejected');
        return Buffer.from([0, 128, 255, downloads]);
      }
    }
  };
  await vm.runInNewContext(script, {
    require(name) {
      assert.ok(dependencies[name], 'unexpected dependency');
      return dependencies[name];
    },
    console: {
      log() {},
      error(error) {
        errors.push(error.message);
      }
    },
    process: {
      exit(code) {
        assert.equal(code, 1);
      }
    }
  });
  return { writes, errors, downloads };
}

const css = '@font-face{src:url(https://fonts.gstatic.com/a.woff2)}\n@font-face{src:url(https://fonts.gstatic.com/b.woff2)}';
test('failed font download leaves all current assets untouched', async () => {
  const result = await run(css, 1);
  assert.deepEqual(result.errors, ['font download rejected']);
  assert.equal(result.writes.size, 0);
});
test('successful downloads preserve binary fonts and use local stylesheet URLs', async () => {
  const { writes, errors } = await run(css);
  assert.deepEqual(errors, []);
  assert.deepEqual(writes.get('public/font-0.woff2'), Buffer.from([0, 128, 255, 1]));
  assert.deepEqual(writes.get('public/font-1.woff2'), Buffer.from([0, 128, 255, 2]));
  assert.doesNotMatch(writes.get('public/fonts.css'), /https:/);
  assert.match(writes.get('public/style.css'), /^@import url\('\/assets\/fonts.css'\);/);
});
test('empty or excessive font lists are rejected before downloads or asset writes', async () => {
  for (const input of ['body{}', Array(33).fill('url(https://fonts.gstatic.com/a.woff2)').join('\n')]) {
    const result = await run(input);
    assert.equal(result.downloads, 0);
    assert.equal(result.writes.size, 0);
    assert.equal(result.errors.length, 1);
  }
});
