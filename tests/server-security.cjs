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
const selects = [];
const articles = [
  {
    id: 1,
    title: 'Ringkasan fixture',
    slug: 'ringkasan-fixture',
    summary: 'Ringkasan dari penerbit',
    source_name: 'Fixture Media',
    article_url: 'https://example.com/ringkasan',
    published_at: '2026-12-01T00:00:00Z',
    category: 'pasar',
    visible: true,
    source_scope: 'indonesia',
    language: 'id',
    content_kind: 'ringkasan'
  },
  {
    id: 2,
    title: 'Analisis fixture',
    slug: 'analisis-fixture',
    summary: 'Analisis original dari data fixture',
    source_name: 'unggas.net · Analisis FRED',
    article_url: 'urn:unggas:fixture',
    published_at: '2026-12-02T00:00:00Z',
    category: 'pasar',
    visible: true,
    source_scope: 'internasional',
    language: 'id',
    content_kind: 'analisis_data',
    content_blocks: [{ type: 'paragraph', text: 'Analisis original fixture.' }],
    data_snapshot: {
      reference_period: '2026-11-01',
      provider: 'Fixture Provider',
      series_id: 'FIXTURE',
      fetched_at: '2026-12-02T00:00:00Z',
      source_last_updated: '2026-12-01T00:00:00Z',
      source_url: 'https://example.com/data'
    }
  }
];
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
    async query(sql, values = []) {
      if (/^(INSERT INTO prices|UPDATE articles SET visible)/.test(sql)) mutations.push({ sql, values });
      if (/^SELECT/.test(sql.trim())) selects.push({ sql, values });
      if (/SELECT \* FROM articles WHERE id=\$1 AND visible=true/.test(sql)) {
        const article = articles.find((item) => item.id === Number(values[0]));
        return { rows: article ? [article] : [], rowCount: article ? 1 : 0 };
      }
      if (/FROM articles WHERE visible=true AND language='id'/.test(sql)) {
        const excluded = sql.includes("content_kind <> 'ringkasan'");
        const rows = articles.filter((item) => item.language === 'id' && (!excluded || item.content_kind !== 'ringkasan'));
        return { rows, rowCount: rows.length };
      }
      if (/FROM articles WHERE visible=true/.test(sql)) return { rows: articles, rowCount: articles.length };
      return { rows: [], rowCount: 0 };
    }
    async connect() {
      return { query: this.query.bind(this), release() {} };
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
    './community-prices.cjs': { async start() {} },
    './husfarm-prices.cjs': { async start() {} },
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
      env: { ADMIN_PASSWORD: 'dummy-test-password', NODE_ENV: 'test', CF_ANALYTICS_TOKEN: 'fixture-token' },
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
  const body = {
    csrf,
    commodity: 'telur',
    price: '25000',
    unit: 'kg',
    region: 'Fixture',
    price_type: 'konsumen',
    source_name: 'Fixture',
    source_url: 'https://example.com/price',
    observed_at: '2020-01-01'
  };
  const before = mutations.length;
  for (const patch of [{ unit: 'ekor' }, { source_url: 'https://' }, { observed_at: '2020-02-31' }, { price: '0.001' }]) {
    const response = await fetch(origin + '/internal/price', {
      method: 'POST',
      headers: { authorization },
      body: new URLSearchParams({ ...body, ...patch }),
      redirect: 'manual'
    });
    assert.equal(response.status, 400);
  }
  assert.equal(mutations.length, before);
  const response = await fetch(origin + '/internal/price', {
    method: 'POST',
    headers: { authorization },
    body: new URLSearchParams(body),
    redirect: 'manual'
  });
  assert.equal(response.status, 303);
  assert.match(mutations.at(-1).sql, /ON CONFLICT.*observed_at/);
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

const readJsonLd = (html) => JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);

test('SEO robots and sitemap distinguish metadata summaries from original analysis', async () => {
  const metadataResponse = await fetch(origin + '/berita/artikel/1/ringkasan-fixture');
  const metadataHtml = await metadataResponse.text();
  assert.equal(metadataResponse.status, 200);
  assert.match(metadataHtml, /<meta name="robots" content="noindex,follow">/);
  assert.doesNotMatch(metadataHtml, /"@type":"NewsArticle"/);
  assert.match(metadataHtml, /"@type":"WebPage"/);

  const analysisResponse = await fetch(origin + '/berita/artikel/2/analisis-fixture');
  const analysisHtml = await analysisResponse.text();
  assert.equal(analysisResponse.status, 200);
  assert.match(analysisHtml, /<meta name="robots" content="index,follow,max-image-preview:large">/);
  assert.match(analysisHtml, /"@type":"NewsArticle"/);

  selects.length = 0;
  const sitemapResponse = await fetch(origin + '/sitemap.xml');
  const sitemap = await sitemapResponse.text();
  const sitemapQuery = selects.find((entry) => entry.sql.includes("language='id'"));
  assert.ok(sitemapQuery);
  assert.match(sitemapQuery.sql, /content_kind <> 'ringkasan'/);
  assert.ok(!sitemap.includes('/berita/artikel/1/ringkasan-fixture'));
  assert.ok(sitemap.includes('/berita/artikel/2/analisis-fixture'));
});

test('paginated news pages have self-referencing canonical URLs', async () => {
  const firstResponse = await fetch(origin + '/berita');
  const firstHtml = await firstResponse.text();
  assert.ok(firstHtml.includes('<link rel="canonical" href="https://unggas.net/berita">'));

  const secondResponse = await fetch(origin + '/berita?halaman=2');
  const secondHtml = await secondResponse.text();
  assert.ok(secondHtml.includes('<link rel="canonical" href="https://unggas.net/berita?halaman=2">'));
  assert.ok(secondHtml.includes('<meta property="og:url" content="https://unggas.net/berita?halaman=2">'));
  const data = readJsonLd(secondHtml);
  assert.equal(data['@graph'].find((item) => item['@type'] === 'WebPage').url, 'https://unggas.net/berita?halaman=2');

  const filteredResponse = await fetch(origin + '/berita/pasar?q=ayam&halaman=2');
  const filteredHtml = await filteredResponse.text();
  assert.ok(filteredHtml.includes('<link rel="canonical" href="https://unggas.net/berita/pasar?q=ayam&amp;halaman=2">'));
});

test('price titles and H1 match commodity units and keep one H1', async () => {
  for (const [route, title, heading] of [
    ['/harga/ayam-broiler', 'Harga Ayam broiler hidup terbaru per kg dan daerah · unggas.net', '<h1>Harga ayam broiler hidup terbaru</h1>'],
    ['/harga/doc', 'Harga DOC broiler terbaru per ekor dan daerah · unggas.net', '<h1>Harga DOC broiler terbaru</h1>']
  ]) {
    const response = await fetch(origin + route);
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.ok(html.includes('<title>' + title + '</title>'), route);
    assert.ok(html.includes(heading), route);
    assert.ok(html.includes('<details class="price-filters"><summary>Filter:'), route);
    assert.equal((html.match(/<h1>/g) || []).length, 1, route);
  }
});

test('stylesheet URLs carry the current release version', async () => {
  const response = await fetch(origin + '/');
  const html = await response.text();
  const hrefs = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(hrefs.length, 5);
  for (const href of hrefs) assert.match(href, /\?v=20261220-1$/, href);
});

test('analytics beacon sends RUM to the same-origin endpoint', async () => {
  const html = await (await fetch(origin + '/')).text();
  const match = html.match(/data-cf-beacon='([^']+)'/);
  assert.ok(match, 'analytics snippet is rendered');
  const config = JSON.parse(match[1]);
  assert.equal(config.token, 'fixture-token');
  assert.equal(config.send.to, 'https://unggas.net/cdn-cgi/rum');
});

test('guide metadata uses its summary and omits unverified dates', async () => {
  const response = await fetch(origin + '/panduan/broiler/persiapan-kandang-sebelum-doc-datang');
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.ok(
    html.includes(
      '<meta name="description" content="Pemeriksaan pemanas, air minum, pakan, dan perilaku anak ayam pada awal pemeliharaan.">'
    )
  );
  assert.doesNotMatch(html, /1 Des 2026/);
  const data = readJsonLd(html);
  const article = data['@graph'].find((item) => item['@type'] === 'Article');
  assert.equal(article.author.name, 'unggas.net');
  assert.equal(article.datePublished, undefined);
  assert.equal(article.dateModified, undefined);
});
