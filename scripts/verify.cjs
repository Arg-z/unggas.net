const { chromium } = require('/home/ubuntu/uji-browser/node_modules/playwright');
(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  let failures = [];
  const page = await browser.newPage();
  page.on('pageerror', (e) => failures.push(e.message));
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('http://127.0.0.1:3020/', { waitUntil: 'networkidle' });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    if (overflow) failures.push('overflow ' + width);
    await page.screenshot({ path: `/home/ubuntu/unggas-portal/screenshot-${width}.png`, fullPage: true });
  }
  for (const route of [
    '/harga',
    '/harga/ayam-broiler',
    '/harga/telur',
    '/harga/doc',
    '/harga/pakan',
    '/harga/riwayat',
    '/berita',
    '/berita/industri',
    '/berita/kesehatan',
    '/berita/pasar',
    '/berita/kebijakan',
    '/panduan',
    '/panduan/broiler',
    '/cari?q=ayam',
    '/tentang-data',
    '/tentang',
    '/kebijakan',
    '/sitemap.xml',
    '/rss.xml',
    '/robots.txt'
  ]) {
    const r = await page.goto('http://127.0.0.1:3020' + route);
    if (r.status() !== 200) failures.push(route + ' ' + r.status());
  }
  await page.goto('http://127.0.0.1:3020/berita');
  const article = page.locator('.news-row h3 a').first();
  if (await article.count()) {
    await article.click();
    if (!(await page.locator('a.button').count())) failures.push('article source missing');
  }
  const r = await page.request.get('http://127.0.0.1:3020/internal');
  if (r.status() !== 401) failures.push('internal not protected');
  const nf = await page.request.get('http://127.0.0.1:3020/nonexistent');
  if (nf.status() !== 404) failures.push('404');
  console.log(JSON.stringify({ failures, title: await page.title() }));
  await browser.close();
  if (failures.length) process.exit(1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
