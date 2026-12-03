const assert = require('node:assert/strict');
const { test } = require('node:test');
const https = require('node:https');
const dns = require('node:dns');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { fetchDocument, fetchText, fetchBytes, isPublicAddress, publicLookup } = require('../safe-fetch.cjs');

function fixture(t, responses) {
  const calls = [];
  const streams = [];
  t.mock.method(https, 'get', (url, options, callback) => {
    const request = new EventEmitter();
    const data = responses[calls.length];
    calls.push({ url: url.href, options });
    assert.ok(data, 'unexpected request');
    if (data.connectStall) {
      options.signal.addEventListener('abort', () => request.emit('error', new Error('deadline reached')), { once: true });
      return request;
    }
    process.nextTick(() => {
      const response = new PassThrough();
      if (data.abortedOnDestroy) {
        const destroy = response.destroy.bind(response);
        response.destroy = (...args) => {
          response.emit('aborted');
          return destroy(...args);
        };
      }
      streams.push(response);
      response.statusCode = data.status || 200;
      response.headers = data.headers || {};
      const abort = () => {
        response.destroy();
        request.emit('error', new Error('deadline reached'));
      };
      options.signal.addEventListener('abort', abort, { once: true });
      response.once('close', () => options.signal.removeEventListener('abort', abort));
      callback(response);
      if (data.abortBody) {
        response.emit('aborted');
        response.destroy();
        return;
      }
      if (data.bodyError) {
        response.destroy(new Error('fixture body error'));
        return;
      }
      if (data.stall) return;
      for (const chunk of data.chunks || [data.text || 'fixture']) {
        if (response.destroyed) break;
        response.write(Buffer.from(chunk));
      }
      if (!response.destroyed) response.end();
    });
    return request;
  });
  return { calls, streams };
}

test('public address policy excludes local, private, mapped and special networks', () => {
  for (const address of [
    '127.0.0.1',
    '10.2.3.4',
    '172.16.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '192.0.2.1',
    '224.0.0.1',
    '255.255.255.255',
    '::1',
    '::',
    'fc00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '2002:7f00:1::',
    '2001:db8::1',
    '64:ff9b::7f00:1',
    'invalid'
  ]) {
    assert.equal(isPublicAddress(address), false, address);
  }
  for (const address of ['1.1.1.1', '8.8.8.8', '2606:4700:4700::1111', '2001:4860:4860::8888']) {
    assert.equal(isPublicAddress(address), true, address);
  }
});
test('DNS records are validated and the checked records are returned to the connector', async (t) => {
  let records = [
    { address: '1.1.1.1', family: 4 },
    { address: '2606:4700::1', family: 6 }
  ];
  t.mock.method(dns, 'lookup', (_host, options, callback) => {
    assert.equal(options.all, true);
    callback(null, records);
  });
  const lookup = (options) =>
    new Promise((resolve, reject) =>
      publicLookup('publisher.example', options, (error, address, family) => (error ? reject(error) : resolve({ address, family })))
    );
  assert.deepEqual((await lookup({ all: true })).address, records);
  assert.deepEqual(await lookup({ family: 6 }), { address: records[1].address, family: 6 });
  records = [
    { address: '1.1.1.1', family: 4 },
    { address: '127.0.0.1', family: 4 }
  ];
  await assert.rejects(lookup({ all: true }), /bukan jaringan publik/);
});
test('bounded HTTPS text and canonical www redirect remain supported', async (t) => {
  const f = fixture(t, [{ status: 301, headers: { location: 'https://publisher.example/feed' } }, { text: '<rss>fixture</rss>' }]);
  const result = await fetchDocument('https://www.publisher.example/start');
  assert.deepEqual(result, { text: '<rss>fixture</rss>', url: 'https://publisher.example/feed' });
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[0].options.lookup, publicLookup);
  assert.equal(f.calls[0].options.agent, false);
  assert.equal(f.calls[0].options.headers['Accept-Encoding'], 'identity');
  assert.equal(f.calls[0].options.signal, f.calls[1].options.signal);
});
test('off-policy redirects are rejected before a second request', async (t) => {
  for (const location of [
    'http://publisher.example/feed',
    'https://other.example/feed',
    'https://127.0.0.1/feed',
    'https://[::1]/feed',
    'https://user:password@publisher.example/feed',
    'https://publisher.example:8443/feed',
    'https://[invalid'
  ]) {
    const f = fixture(t, [{ status: 302, headers: { location } }]);
    await assert.rejects(fetchText('https://publisher.example/feed'));
    assert.equal(f.calls.length, 1);
    t.mock.restoreAll();
  }
});
test('publisher allowlist accepts subdomains only when explicitly configured', async (t) => {
  const f = fixture(t, [{ text: 'fixture' }]);
  await assert.rejects(fetchText('https://news.publisher.example/', { allowedHosts: ['publisher.example'] }), /tidak diizinkan/);
  assert.equal(f.calls.length, 0);
  assert.equal(
    await fetchText('https://news.publisher.example/', { allowedHosts: ['publisher.example'], allowSubdomains: true }),
    'fixture'
  );
});
test('declared and streaming response limits close the response', async (t) => {
  for (const data of [
    { headers: { 'content-length': '17' }, text: 'unused' },
    { chunks: ['12345678', '12345678', 'x'] },
    { headers: { 'content-encoding': 'gzip' }, text: 'unused' }
  ]) {
    const f = fixture(t, [data]);
    await assert.rejects(fetchText('https://publisher.example/', { maxBytes: 16 }), /batas ukuran|tanpa kompresi/);
    assert.equal(f.streams[0].destroyed, true);
    t.mock.restoreAll();
  }
});
test('exact byte boundary is accepted', async (t) => {
  fixture(t, [{ chunks: ['12345678', '12345678'] }]);
  assert.equal(await fetchText('https://publisher.example/', { maxBytes: 16 }), '1234567812345678');
});
test('HTTP failures and redirect loops stop without parsing content', async (t) => {
  fixture(t, [{ status: 503 }]);
  await assert.rejects(fetchText('https://publisher.example/'), /HTTP 503/);
  t.mock.restoreAll();
  const f = fixture(
    t,
    Array.from({ length: 4 }, () => ({ status: 302, headers: { location: '/again' } }))
  );
  await assert.rejects(fetchText('https://publisher.example/'), /Batas redirect/);
  assert.equal(f.calls.length, 4);
});
test('deadline cancels a stalled response', async (t) => {
  const f = fixture(t, [{ stall: true }]);
  const keepAlive = setTimeout(() => {}, 200);
  try {
    await assert.rejects(fetchText('https://publisher.example/', { timeoutMs: 20 }), /deadline/);
    assert.equal(f.streams[0].destroyed, true);
  } finally {
    clearTimeout(keepAlive);
  }
});
test('binary downloads preserve exact bytes', async (t) => {
  const bytes = Buffer.from([0, 127, 128, 255, 0, 254]);
  fixture(t, [{ chunks: [bytes] }]);
  assert.deepEqual(await fetchBytes('https://publisher.example/font.woff2'), bytes);
});
test('oversized response keeps its size error when close also emits aborted', async (t) => {
  const f = fixture(t, [{ chunks: ['123456789'], abortedOnDestroy: true }]);
  await assert.rejects(fetchText('https://publisher.example/', { maxBytes: 8 }), /batas ukuran/);
  assert.equal(f.streams[0].destroyed, true);
});
test('missing redirect target, aborted body and body errors reject cleanly', async (t) => {
  for (const [data, message] of [
    [{ status: 302 }, /tanpa tujuan/],
    [{ abortBody: true }, /terputus/],
    [{ bodyError: true }, /fixture body error/]
  ]) {
    const f = fixture(t, [data]);
    await assert.rejects(fetchText('https://publisher.example/'), message);
    assert.equal(f.streams[0].destroyed, true);
    t.mock.restoreAll();
  }
});
test('deadline also bounds connection setup and later redirect hops', async (t) => {
  for (const responses of [[{ connectStall: true }], [{ status: 302, headers: { location: '/next' } }, { connectStall: true }]]) {
    const f = fixture(t, responses);
    const keepAlive = setTimeout(() => {}, 200);
    try {
      await assert.rejects(fetchText('https://publisher.example/', { timeoutMs: 20 }), /deadline/);
      assert.equal(f.calls.length, responses.length);
      assert.ok(f.streams.every((response) => response.destroyed));
    } finally {
      clearTimeout(keepAlive);
      t.mock.restoreAll();
    }
  }
});
