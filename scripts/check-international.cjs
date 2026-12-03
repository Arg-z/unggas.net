require('dotenv').config({ quiet: true });
const assert = require('assert/strict');
const { Pool } = require('pg');
const { chromium } = require('/home/ubuntu/uji-browser/node_modules/playwright');
const { relevant } = require('../relevance.cjs');
(async () => {
  assert(relevant('WOAH urges stronger surveillance as bird flu outbreaks rise'));
  assert(relevant('Brazil chicken exports on course for record year'));
  assert(!relevant('Sapi Holstein di Indonesia', 'Peternakan sapi berkembang'));
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  const counts = (
    await db.query(
      `SELECT source_name,source_scope,count(*)::int count,max(published_at) latest FROM articles WHERE visible=true GROUP BY source_name,source_scope ORDER BY source_name`
    )
  ).rows;
  assert(counts.filter((r) => r.source_scope === 'internasional').length >= 2);
  assert(
    (
      await db.query(
        "SELECT count(*)::int n FROM articles WHERE source_scope='internasional' AND visible=true AND published_at::date='2026-12-01'"
      )
    ).rows[0].n > 0
  );
  assert.equal((await db.query('SELECT count(*)::int n FROM articles WHERE published_at>now()')).rows[0].n, 0);
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const base of ['http://127.0.0.1:3020', 'https://unggas.net']) {
    const r = await page.goto(base + '/berita/internasional', { waitUntil: 'networkidle' });
    assert.equal(r.status(), 200);
    assert((await page.locator('h1').innerText()).includes('internasional'));
    const articles = page.locator('.news-row');
    assert((await articles.count()) > 0);
    for (const label of await articles.locator('.eyebrow').allTextContents()) assert(label.includes('Sumber internasional'));
    await articles.locator('h3 a').first().click();
    assert.equal(await page.locator('h1').getAttribute('lang'), 'en');
    const original = await page.locator('a.button').getAttribute('href');
    assert(original.startsWith('https://'));
    assert((await page.locator('.byline').innerText()).includes('Bahasa Inggris'));
    const schema = JSON.parse(await page.locator('script[type="application/ld+json"]').innerText());
    assert.equal(schema.inLanguage, 'en');
    await page.goto(base + '/berita/indonesia');
    for (const label of await page.locator('.news-row .eyebrow').allTextContents()) assert(label.includes('Sumber Indonesia'));
    await page.goto(base + '/berita/kesehatan?sumber=internasional');
    assert((await page.locator('.news-row').count()) > 0);
    for (const label of await page.locator('.news-row .eyebrow').allTextContents())
      assert(label.includes('kesehatan') && label.includes('Sumber internasional'));
    await page.goto(base + '/berita/internasional');
    const next = page.getByRole('link', { name: 'Berikutnya →', exact: true });
    if (await next.count()) {
      await next.click();
      assert(new URL(page.url()).searchParams.get('halaman') === '2');
      for (const label of await page.locator('.news-row .eyebrow').allTextContents()) assert(label.includes('Sumber internasional'));
    }
    await page.goto(base + '/cari?q=poultry');
    assert((await page.locator('.news-row').count()) > 0);
    const feed = await (await page.request.get(base + '/rss.xml')).text();
    assert(feed.includes('<item>'));
  }
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('https://unggas.net/berita/internasional', { waitUntil: 'networkidle' });
    assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'overflow at ' + width);
    if (width === 390 || width === 1440) await page.screenshot({ path: 'international-' + width + '.png', fullPage: true });
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ status: 'PASS', sources: counts, widths: [390, 768, 1024, 1440] }));
  await browser.close();
  await db.end();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
