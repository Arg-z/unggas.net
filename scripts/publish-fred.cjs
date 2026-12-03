require('dotenv').config({ quiet: true });
const fs = require('fs');
const { Pool } = require('pg');
const news = require('../fred-news.cjs');

(async () => {
  const key = fs.readFileSync(0, 'utf8').trim();
  if (!/^[a-z0-9]{32}$/.test(key)) throw Error('API key FRED tidak sesuai format');
  const fetchedAt = new Date().toISOString();
  async function fetchFred(path, params) {
    const url = new URL('https://api.stlouisfed.org/fred/' + path);
    url.search = new URLSearchParams({ ...params, api_key: key, file_type: 'json' });
    return JSON.parse(await require('../safe-fetch.cjs').fetchText(url, { maxBytes: 1024 * 1024, maxRedirects: 0 }));
  }
  const reports = [];
  for (const config of news.series) {
    const metadata = await fetchFred('series', { series_id: config.id });
    const data = await fetchFred('series/observations', { series_id: config.id, sort_order: 'desc', limit: '2' });
    if (!metadata.seriess?.[0]) throw Error('Metadata FRED kosong: ' + config.id);
    reports.push(news.compose(config, metadata.seriess[0], data, fetchedAt));
  }
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await news.schema(db);
    console.log(JSON.stringify({ articles: await news.publish(db, reports) }));
  } finally {
    await db.end();
  }
})().catch((e) => {
  console.error(String(e.message).replace(/api_key=[^&\s]+/g, 'api_key=[REDACTED]'));
  process.exit(1);
});
