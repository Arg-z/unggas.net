require('dotenv').config({ quiet: true });
const assert = require('assert/strict');
const { Pool } = require('pg');
const { chromium } = require('/home/ubuntu/uji-browser/node_modules/playwright');
const { definitions } = require('../market-data.cjs');
(async () => {
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  const counts = (await db.query('SELECT commodity,count(*)::int n FROM prices GROUP BY commodity')).rows;
  assert(counts.find((c) => c.commodity === 'telur').n > 15);
  assert(counts.find((c) => c.commodity === 'daging-ayam-ras').n > 20);
  const global = (await db.query('SELECT series_id,count(*)::int n FROM market_observations GROUP BY series_id')).rows;
  assert.equal(global.length, 6);
  assert(global.every((s) => s.n >= 30));
  assert.equal((await db.query('SELECT count(*)::int n FROM prices WHERE price<=0 OR observed_at>CURRENT_DATE')).rows[0].n, 0);
  const duplicate = await db.query(
    'SELECT commodity,region,source_name,observed_at FROM prices GROUP BY commodity,region,source_name,observed_at HAVING count(*)>1'
  );
  assert.equal(duplicate.rows.length, 0);
  const selectedMarket = 'Pekanbaru · Pasar Cik Puan';
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const base of ['http://127.0.0.1:3020', 'https://unggas.net']) {
    for (const config of definitions) {
      const r = await page.goto(base + '/harga/internasional/' + config.id + '?bulan=36', { waitUntil: 'networkidle' });
      assert.equal(r.status(), 200);
      assert((await page.locator('main').innerText()).includes(config.unit));
      assert((await page.locator('tbody tr').count()) >= 30);
      assert.equal(await page.locator('svg[role="img"]').count(), 1);
      const rawPeriod = (
        await db.query("SELECT to_char(max(period),'YYYY-MM-DD') AS period FROM market_observations WHERE series_id=$1", [config.id])
      ).rows[0].period;
      const expectedMonth = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(rawPeriod)
      );
      assert.equal(await page.locator('tbody tr').first().locator('td').first().innerText(), expectedMonth);
      const chartPath = await page.locator('svg path[fill="none"]').getAttribute('d');
      assert((chartPath.match(/L/g) || []).length >= 25, 'monthly points must connect across consecutive calendar months');
      const content = await page.content();
      assert(!content.includes('api_key='));
    }
    await page.goto(base + '/harga/daging-ayam-ras?pasar=' + encodeURIComponent(selectedMarket));
    assert.equal(await page.locator('h1').innerText(), 'Daging ayam ras');
    assert.equal(await page.locator('select[name="pasar"]').inputValue(), selectedMarket);
    const cells = await page.locator('tbody tr td:nth-child(4)').allTextContents();
    assert(cells.length > 0 && cells.every((s) => s.includes(selectedMarket)));
    assert((await page.locator('tbody').innerText()).includes('24.000'));
    await page.goto(base + '/harga/telur');
    assert((await page.locator('select[name="pasar"] option').count()) > 10);
    await page.selectOption('select[name="pasar"]', selectedMarket);
    await page.getByRole('button', { name: 'Tampilkan data', exact: true }).click();
    assert(new URL(page.url()).searchParams.get('pasar') === selectedMarket);
    assert((await page.locator('tbody').innerText()).includes('25.067'));
    await page.goto(base + '/cari?q=daging');
    assert((await page.locator('a[href="/harga/daging-ayam-ras"]').count()) > 0);
    const sitemap = await (await page.request.get(base + '/sitemap.xml')).text();
    assert(sitemap.includes('/harga/daging-ayam-ras'));
    for (const config of definitions) assert(sitemap.includes('/harga/internasional/' + config.id));
    await page.goto(base + '/berita/artikel/173/analisis-fred-harga-unggas-global-september-2026');
    assert((await page.locator('h1').innerText()).includes('1,02%'));
    await page.goto(base + '/panduan');
    assert.equal(await page.locator('.guide-articles .news-row').count(), 7);
    assert.equal((await page.request.get(base + '/internal')).status(), 401);
  }
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/', '/harga/telur', '/harga/daging-ayam-ras', '/harga/internasional?seri=PSMEAUSDM&bulan=36']) {
      await page.goto('https://unggas.net' + path, { waitUntil: 'networkidle' });
      assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `overflow ${width} ${path}`);
      if ([390, 1440].includes(width) && path.startsWith('/harga/internasional'))
        await page.screenshot({ path: 'expanded-market-' + width + '.png', fullPage: true });
    }
  }
  assert.deepEqual(errors, []);
  const total = counts.reduce((n, c) => n + c.n, 0);
  console.log(
    JSON.stringify({
      status: 'PASS',
      localObservations: total,
      commodities: counts,
      globalSeries: global,
      globalObservations: global.reduce((n, s) => n + s.n, 0),
      widths: [390, 768, 1024, 1440]
    })
  );
  await browser.close();
  await db.end();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
