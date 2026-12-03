require('dotenv').config({ quiet: true });
const assert = require('assert/strict'),
  { chromium } = require('/home/ubuntu/uji-browser/node_modules/playwright'),
  { Pool } = require('pg'),
  guides = require('../guides.json'),
  adapter = require('../price-adapter.cjs'),
  fs = require('fs');
(async () => {
  const parsed = adapter.extract(fs.readFileSync('probe-kebumen.html', 'utf8'));
  assert(parsed.length > 10);
  assert(parsed.every((r) => r.price > 0));
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  const a = await db.query('SELECT count(*)::int n FROM articles WHERE visible=true'),
    p = await db.query('SELECT count(*)::int n FROM prices');
  assert(a.rows[0].n > 0, 'News is empty');
  assert(p.rows[0].n > 0, 'Prices empty');
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  let errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const base of ['http://127.0.0.1:3020', 'https://unggas.net']) {
    await page.goto(base + '/', { waitUntil: 'networkidle' });
    assert((await page.locator('.news-row').count()) > 7);
    assert(!(await page.getByText('Belum ada berita yang sesuai', { exact: true }).count()));
    for (const g of guides) {
      const r = await page.goto(base + `/panduan/${g.category}/${g.slug}`);
      assert.equal(r.status(), 200);
      assert.equal(await page.locator('h1').innerText(), g.title);
      assert((await page.locator('.guide-sources a').count()) > 0);
    }
    await page.goto(base + '/cari?q=biosekuriti');
    assert((await page.locator('a[href*="biosekuriti-harian"]').count()) > 0);
    await page.goto(base + '/harga/telur');
    assert((await page.locator('tbody tr').count()) > 5);
    assert((await page.locator('svg').count()) > 0);
    assert((await page.locator('tbody').innerText()).includes('Kebumen'));
    const sitemap = await (await page.request.get(base + '/sitemap.xml')).text();
    assert(sitemap.includes(guides[0].slug));
  }
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/', '/harga/telur', '/panduan', '/panduan/kesehatan/biosekuriti-harian-di-pintu-kandang']) {
      await page.goto('https://unggas.net' + path, { waitUntil: 'networkidle' });
      assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `Overflow ${width} ${path}`);
      if (path === '/' || path.startsWith('/panduan/kesehatan'))
        await page.screenshot({ path: `content-${width}-${path === '/' ? 'home' : 'guide'}.png`, fullPage: true });
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      news: a.rows[0].n,
      guides: guides.length,
      priceObservations: p.rows[0].n,
      validatedMarkets: [...new Set(parsed.map((r) => r.region))],
      widths: [390, 768, 1024, 1440],
      status: 'PASS'
    })
  );
  await browser.close();
  await db.end();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
