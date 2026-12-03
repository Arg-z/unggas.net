const fs = require('fs');
const { fetchText, fetchBytes } = require('../safe-fetch.cjs');
const stylePath = 'public/style.css';
(async () => {
  const url = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Source+Serif+4:wght@400;500;600&display=swap';
  let css = await fetchText(url, { allowedHosts: ['fonts.googleapis.com'], maxBytes: 128 * 1024 });
  const matches = [...css.matchAll(/url\((https:[^)]+)\)/g)];
  if (!matches.length || matches.length > 32) throw Error('Jumlah sumber font tidak valid');
  const fonts = [];
  let i = 0;
  for (const match of matches) {
    const path = `font-${i++}.woff2`;
    const body = await fetchBytes(match[1], { allowedHosts: ['fonts.gstatic.com'] });
    fonts.push({ path, body });
    css = css.replace(match[1], '/assets/' + path);
  }
  for (const { path, body } of fonts) fs.writeFileSync('public/' + path, body);
  fs.writeFileSync('public/fonts.css', css);
  let style = fs.readFileSync(stylePath, 'utf8');
  style = style.replace(/^@import[^;]+;\n/, "@import url('/assets/fonts.css');\n");
  fs.writeFileSync(stylePath, style);
  console.log('Self hosted fonts:', i);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
