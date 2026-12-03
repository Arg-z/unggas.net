require('dotenv').config({ quiet: true });
const assert = require('assert/strict');
const { Pool } = require('pg');
const { chromium } = require('/home/ubuntu/uji-browser/node_modules/playwright');
const news = require('../fred-news.cjs');

(async () => {
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  const { rows } = await db.query("SELECT * FROM articles WHERE content_kind='analisis_data' ORDER BY id");
  assert.equal(rows.length, 3);
  for (const a of rows) {
    assert.equal(a.language, 'id');
    assert.equal(a.source_scope, 'internasional');
    assert.equal(a.category, 'pasar');
    const snapshot = a.data_snapshot;
    const [latest, previous] = snapshot.observations;
    const expected = ((Number(latest.value) - Number(previous.value)) / Number(previous.value)) * 100;
    assert(Math.abs(snapshot.calculated_change_percent - expected) < 1e-10);
    assert(a.content_blocks.length >= 10);
    const config = news.series.find((s) => s.id === snapshot.series_id);
    const metadata = { id: config.id, title: config.name, frequency: 'Monthly', units: config.apiUnit };
    assert.throws(() =>
      news.compose(config, { ...metadata, units: 'Rupiah' }, { observations: [latest, previous] }, new Date().toISOString())
    );
    assert.throws(() => news.compose(config, metadata, { observations: [latest, { ...previous, value: '0' }] }, new Date().toISOString()));
    assert.throws(() =>
      news.compose(config, metadata, { observations: [latest, { ...previous, date: '2020-01-01' }] }, new Date().toISOString())
    );
  }
  assert.equal((await db.query("SELECT count(*)::int n FROM prices WHERE source_name ILIKE '%FRED%'")).rows[0].n, 0);
  const idsBefore = rows.map((a) => a.id);
  const repeats = await news.publish(
    db,
    rows.map((a) => ({
      title: a.title,
      summary: a.summary,
      slug: a.slug,
      stableId: a.normalized_title,
      blocks: a.content_blocks,
      snapshot: a.data_snapshot,
      sourceUrl: a.data_snapshot.source_url
    }))
  );
  assert(repeats.every((r) => !r.created));
  assert.deepEqual(
    repeats.map((r) => r.id),
    idsBefore
  );
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const base of ['http://127.0.0.1:3020', 'https://unggas.net']) {
    for (const a of rows) {
      const response = await page.goto(base + new URL(a.article_url).pathname, { waitUntil: 'networkidle' });
      assert.equal(response.status(), 200);
      assert.equal(await page.locator('h1').innerText(), a.title);
      assert((await page.locator('.byline').innerText()).includes('Analisis data · Bahasa Indonesia'));
      assert.equal(await page.locator('table tbody tr').count(), 2);
      assert.equal(await page.locator('.guide-sources a.button').getAttribute('href'), a.data_snapshot.source_url);
      const schema = JSON.parse(await page.locator('script[type="application/ld+json"]').innerText());
      assert.equal(schema.inLanguage, 'id');
      assert.equal(schema['@type'], 'NewsArticle');
      assert(!(await page.content()).includes('api_key='));
      assert.equal(await page.locator('link[href*="/assets/content.css"]').count(), 1);
    }
    await page.goto(base + '/berita/internasional');
    const originals = page.locator('.news-row').filter({ hasText: 'unggas.net · Analisis FRED' });
    assert.equal(await originals.count(), 3);
    for (const text of await originals.locator('.eyebrow').allTextContents()) {
      assert(text.includes('Analisis data') && text.includes('Bahasa Indonesia'));
      assert(!text.includes('Bahasa Inggris'));
    }
    await page.goto(base + '/cari?q=FRED');
    assert.equal(await page.locator('.news-row').filter({ hasText: 'Analisis FRED' }).count(), 3);
    const rss = await (await page.request.get(base + '/rss.xml')).text();
    const sitemap = await (await page.request.get(base + '/sitemap.xml')).text();
    for (const a of rows) {
      assert(rss.includes(a.title));
      assert(sitemap.includes(a.article_url));
    }
    await page.goto(base + '/harga/telur');
    assert((await page.locator('table tbody tr').count()) > 0);
  }
  const original = (await db.query("SELECT * FROM articles WHERE content_kind='ringkasan' AND visible=true AND language='en' LIMIT 1"))
    .rows[0];
  await page.goto('https://unggas.net/berita/artikel/' + original.id + '/' + original.slug);
  assert.equal(await page.locator('h1').getAttribute('lang'), 'en');
  assert.equal(await page.locator('a.button').getAttribute('href'), original.article_url);
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(rows[0].article_url, { waitUntil: 'networkidle' });
    assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'overflow: ' + width);
    if ([390, 1440].includes(width)) await page.screenshot({ path: 'fred-analysis-' + width + '.png', fullPage: true });
  }
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      status: 'PASS',
      articles: rows.map((a) => ({ title: a.title, url: a.article_url, period: a.data_snapshot.reference_period })),
      idempotence: true,
      widths: [390, 768, 1024, 1440]
    })
  );
  await browser.close();
  await db.end();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
