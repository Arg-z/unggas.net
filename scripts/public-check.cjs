const { chromium } = require('/home/ubuntu/uji-browser/node_modules/playwright');
(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  let errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('https://unggas.net/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  console.log(
    JSON.stringify({
      status: (await page.request.get('https://unggas.net/health')).status(),
      title: await page.title(),
      overflow: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      fonts: await page.evaluate(() => [...document.fonts].map((f) => ({ family: f.family, status: f.status }))),
      errors
    })
  );
  const ctx = await browser.newContext({
    httpCredentials: { username: 'admin', password: require('dotenv').config({ quiet: true }).parsed.ADMIN_PASSWORD }
  });
  const admin = await ctx.newPage();
  await admin.goto('https://unggas.net/internal');
  console.log('admin form', await admin.locator('form.admin-form').count());
  const reject = await admin.request.post('https://unggas.net/internal/price', { form: { price: '1' } });
  console.log('CSRF rejected', reject.status() === 403);
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
