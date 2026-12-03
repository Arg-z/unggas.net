const fs = require('fs');
const stylePath = 'public/style.css';
const currentStyle = fs.readFileSync(stylePath, 'utf8');
fs.writeFileSync(stylePath, currentStyle.replace(/^@import[^\n]*\n/, "@import url('/assets/fonts.css');\n"));
(async () => {
  const url = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Source+Serif+4:wght@400;500;600&display=swap';
  let css = await (await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } })).text();
  let i = 0;
  for (const match of [...css.matchAll(/url\((https:[^)]+)\)/g)]) {
    const path = `font-${i++}.woff2`;
    const r = await fetch(match[1]);
    if (!r.ok) throw Error('font download');
    fs.writeFileSync('public/' + path, Buffer.from(await r.arrayBuffer()));
    css = css.replace(match[1], '/assets/' + path);
  }
  fs.writeFileSync('public/fonts.css', css);
  const p = 'public/style.css';
  let style = fs.readFileSync(p, 'utf8');
  style = style.replace(/^@import[^;]+;\n/, "@import url('/assets/fonts.css');\n");
  fs.writeFileSync(p, style);
  console.log('Self hosted fonts:', i);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
