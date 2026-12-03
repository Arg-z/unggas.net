// Favicon unggas.net (v5) dibuat dari satu sumber SVG, lalu dirender ke PNG dengan Chromium
// (Playwright yang sudah ada di /home/ubuntu/uji-browser, sama seperti check-content.cjs).
// Tema: tinta #111 di atas kertas #fafaf8, aksen hijau tua #223d30 (lihat style.css).
// Jalankan dari root repo:  node scripts/render-icons.cjs <folder keluaran>
// Hasil: favicon-v5.svg, favicon-v5-32.png, favicon-v5-512.png, apple-touch-icon-v5.png (ubin penuh, sudut dibulatkan iOS).
const fs = require('fs');
const path = require('path');
const { chromium } = require('/home/ubuntu/uji-browser/node_modules/playwright');

const INK = '#111';
const PAPER = '#fafaf8';
const GREEN = '#3a5344';

function iconSvg({ rounded = true, border = true } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <title>unggas.net</title>
  <rect x="1" y="1" width="62" height="62" rx="${rounded ? 13 : 0}" fill="${PAPER}"${border ? ` stroke="${INK}" stroke-width="2"` : ''}/>
  <g fill="${GREEN}">
    <circle cx="25.5" cy="15" r="4"/>
    <circle cx="32" cy="12.3" r="4.8"/>
    <circle cx="38.5" cy="15" r="4"/>
  </g>
  <path fill="${INK}" d="M32 17c8.6 0 14.8 12.6 14.8 22C46.8 49.1 40.2 56 32 56S17.2 49.1 17.2 39C17.2 29.6 23.4 17 32 17z"/>
</svg>
`;
}

async function render(browser, svg, size, file) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  const b64 = Buffer.from(svg).toString('base64');
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}img{display:block}</style><img width="${size}" height="${size}" src="data:image/svg+xml;base64,${b64}">`
  );
  await page.screenshot({ path: file, omitBackground: true });
  await page.close();
}

(async () => {
  const out = process.argv[2] || 'public';
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'favicon-v5.svg'), iconSvg());
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  for (const size of [16, 32, 64, 512]) {
    const name = size === 32 ? 'favicon-v5-32.png' : size === 512 ? 'favicon-v5-512.png' : `favicon-v5-${size}.png`;
    await render(browser, iconSvg(), size, path.join(out, name));
  }
  await render(browser, iconSvg({ rounded: false, border: false }), 180, path.join(out, 'apple-touch-icon-v5.png'));
  await browser.close();
  console.log('ikon ditulis ke', out);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
