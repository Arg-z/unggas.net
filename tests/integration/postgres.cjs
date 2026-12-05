const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Pool } = require('pg');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const connection = process.env.UNGGAS_TEST_DATABASE_URL;
test('PostgreSQL integration: HTTP, upsert, visibility, cache, transactions and retention', async () => {
  assert.ok(connection, 'Set UNGGAS_TEST_DATABASE_URL to a disposable local unggas_test database');
  const url = new URL(connection);
  assert.ok(['postgres:', 'postgresql:'].includes(url.protocol));
  assert.ok(
    ['localhost', '127.0.0.1'].includes(url.hostname) && /^\/unggas_test(?:_[a-z0-9_]+)?$/.test(url.pathname),
    'Refusing non-test database'
  );
  // Every run owns an isolated schema. Never truncate an existing table.
  const schema = 'test_' + randomBytes(8).toString('hex');
  const setup = new Pool({ connectionString: connection });
  let db, server;
  try {
    await setup.query('CREATE SCHEMA ' + schema);
    url.searchParams.set('options', '-c search_path=' + schema);
    process.env.DATABASE_URL = url.toString();
    process.env.ADMIN_PASSWORD = 'fixture-only-password';
    ({ db } = require('../../server.cjs'));
    const { app } = require('../../server.cjs');
    const { ensureAll } = require('../../schema.cjs');
    const { storePrices } = require('../../price-ingestion.cjs');
    const { pruneSyncLogs } = require('../../monitoring.cjs');
    await ensureAll(db);
    await ensureAll(db);
    await db.query("INSERT INTO sources(name,type,url) VALUES('Fixture','harga','https://example.com')");
    const article = (
      await db.query(
        "INSERT INTO articles(title,slug,normalized_title,summary,source_name,article_url,published_at,category) VALUES('Audit fixture','audit-fixture','audit-fixture','Fixture summary','Fixture','https://example.com/a',now(),'pasar') RETURNING id"
      )
    ).rows[0];
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    const authorization = 'Basic ' + Buffer.from('admin:fixture-only-password').toString('base64');
    async function get(route, auth = false) {
      return fetch(base + route, { redirect: 'manual', headers: auth ? { authorization } : {} });
    }
    for (const route of [
      '/',
      '/harga',
      '/harga/telur',
      '/berita',
      '/panduan',
      '/tentang-data',
      '/rss.xml',
      '/sitemap.xml',
      '/robots.txt',
      '/health'
    ])
      assert.equal((await get(route)).status, 200, route);
    assert.equal((await get('/internal')).status, 401);
    assert.equal((await get('/berita/artikel/99999999999999/x')).status, 404);
    const detail = '/berita/artikel/' + article.id + '/audit-fixture';
    const raw = db.query.bind(db);
    let queries = 0;
    db.query = (...args) => {
      queries++;
      return raw(...args);
    };
    assert.equal((await get(detail)).status, 200);
    assert.equal(queries, 2, 'normal article uses one fetch and one related query');
    const panel = await get('/internal', true);
    const csrf = (await panel.text()).match(/name="csrf" value="([a-f0-9]{64})"/)[1];
    const form = {
      csrf,
      commodity: 'telur',
      price: '25000',
      unit: 'kg',
      region: 'Audit market',
      price_type: 'konsumen',
      source_name: 'Fixture',
      source_url: 'https://example.com/price',
      observed_at: '2020-01-01'
    };
    async function post(route, body) {
      return fetch(base + route, { method: 'POST', redirect: 'manual', headers: { authorization }, body: new URLSearchParams(body) });
    }
    for (const patch of [{ unit: 'ekor' }, { source_url: 'https://' }, { observed_at: '2020-02-31' }])
      assert.equal((await post('/internal/price', { ...form, ...patch })).status, 400);
    for (const price of ['25000', '26000', '26000']) assert.equal((await post('/internal/price', { ...form, price })).status, 303);
    const prices = await raw('SELECT price FROM prices');
    assert.deepEqual(prices.rows, [{ price: '26000.00' }]);
    assert.match(await (await get('/')).text(), /26\.000/);
    queries = 0;
    await get('/');
    assert.equal(queries, 1, 'warm home uses one uncached news query');
    const fresh = await post('/internal/price', { ...form, price: '27000' });
    assert.equal(fresh.status, 303);
    assert.match(await (await get('/')).text(), /27\.000/);
    assert.equal((await post('/internal/article', { csrf, id: String(article.id), visible: 'false' })).status, 303);
    assert.equal((await get(detail)).status, 404);
    assert.doesNotMatch(await (await get('/')).text(), /Audit fixture/);
    const rows = [{ ...form, price: 28000, region: 'Second market', observed_at: '2020-01-02' }];
    assert.equal(await storePrices(db, rows, 'Fixture'), 1);
    assert.equal(await storePrices(db, rows, 'Fixture'), 0);
    await assert.rejects(storePrices(db, [rows[0], { ...rows[0], price: 5 }], 'Fixture'));
    await raw("INSERT INTO sync_logs(source_name,status,count,created_at) VALUES('Old','berhasil',0,now()-interval '91 days')");
    assert.equal(await pruneSyncLogs(db), 1);
    await raw(
      "INSERT INTO prices(commodity,price,unit,region,price_type,source_name,source_url,observed_at) SELECT 'telur',27000,'kg','Audit city · Market '||g,'konsumen','Fixture','https://example.com/price',(now() AT TIME ZONE 'Asia/Jakarta')::date FROM generate_series(1,501) g"
    );
    require('../../price-cache.cjs').invalidate();
    const history = await get('/harga/telur');
    assert.equal(history.status, 200);
    assert.match(await history.text(), /Ditampilkan maksimal 500 pengamatan terbaru/);

    db.query = raw;
  } finally {
    if (server) await new Promise((r) => server.close(r));
    if (db) await db.end();
    await setup.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
    await setup.end();
  }
});
