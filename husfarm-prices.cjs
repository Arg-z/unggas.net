const { storePrices } = require('./price-ingestion.cjs');
const { fetchText } = require('./safe-fetch.cjs');

const sourceName = 'Husfarm';
const sourceUrl = 'https://husfarm.com/api/';
const feeds = [
  {
    url: 'https://husfarm.com/v1/products/chicken.json',
    commodity: 'daging-ayam-ras',
    quoteTypes: new Set(['broiler-chicken', 'chicken-meat', 'meat-chicken'])
  },
  { url: 'https://husfarm.com/v1/products/chicken-egg.json', commodity: 'telur', quoteTypes: new Set(['chicken-eggs', 'eggs']) }
];

function regionName(quote) {
  if (quote.market === 'fpma-retail-indonesia-national-average') return 'Indonesia · Nasional (FAO FPMA)';
  if (quote.market === 'wfp-pasar-jatinegara-indonesia') return 'Indonesia · Pasar Jatinegara (WFP)';
  const market = String(quote.market || 'pasar-indonesia');
  const town = market.match(/^(kebumen|wonosobo)-/i)?.[1];
  const marketLabel = market
    .replace(/^(kebumen|wonosobo)-/i, '')
    .replace(/^pasar-/, '')
    .replaceAll('-', ' ');
  const title = (value) => value.replace(/\b\w/g, (letter) => letter.toUpperCase());
  return town ? `Indonesia · ${title(town)} · ${title(marketLabel)}`.slice(0, 100) : `Indonesia · ${title(marketLabel)}`.slice(0, 100);
}

function parseFeed(json, feed, today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())) {
  if (!json || !Array.isArray(json.quotes) || json.license !== 'https://creativecommons.org/licenses/by/4.0/')
    throw Error('Format atau lisensi API Husfarm tidak valid');
  const rows = [];
  for (const quote of json.quotes) {
    if (
      quote.country !== 'indonesia' ||
      !feed.quoteTypes.has(quote.quote) ||
      quote.currency !== 'IDR' ||
      quote.unit !== '1 kg' ||
      !Number.isFinite(quote.min) ||
      quote.min <= 0 ||
      quote.min !== quote.max ||
      typeof quote.date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(quote.date) ||
      quote.date > today ||
      typeof quote.url !== 'string' ||
      !/^https:\/\/husfarm\.com\/prices\/quotes\/[\w/-]+\/$/.test(quote.url)
    )
      continue;
    rows.push({
      commodity: feed.commodity,
      price: quote.min,
      unit: 'kg',
      region: regionName(quote),
      price_type: 'konsumen',
      source_name: sourceName,
      source_url: quote.url,
      observed_at: quote.date
    });
  }
  if (!rows.length) throw Error(`Tidak menemukan harga Indonesia yang valid dari ${feed.url}`);
  return rows;
}

async function start(db) {
  await db.query(
    'INSERT INTO sources(name,type,url) VALUES($1,$2,$3) ON CONFLICT(name) DO UPDATE SET type=excluded.type,url=excluded.url',
    [sourceName, 'Source: Husfarm · API harga pasar · CC BY 4.0', sourceUrl]
  );
  let busy = false;
  async function run() {
    if (busy) return;
    busy = true;
    try {
      const rows = [];
      for (const feed of feeds) {
        const text = await fetchText(feed.url, { allowedHosts: ['husfarm.com'], maxBytes: 2 * 1024 * 1024, timeoutMs: 20000 });
        rows.push(...parseFeed(JSON.parse(text), feed));
      }
      const count = await storePrices(db, rows, sourceName);
      console.log(`Husfarm price sync: ${count} observations`);
    } catch (error) {
      await db.query('INSERT INTO sync_logs(source_name,status,count,error) VALUES($1,$2,0,$3)', [
        sourceName,
        'gagal',
        String(error.message).slice(0, 250)
      ]);
      console.error('Husfarm price sync failed:', error.message);
    } finally {
      busy = false;
    }
  }
  await run();
  setInterval(() => run().catch((error) => console.error('Husfarm price sync failed:', error.message)), 60 * 60 * 1000).unref();
}

module.exports = { start, parseFeed, regionName };
