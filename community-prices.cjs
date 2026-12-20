const cheerio = require('cheerio');
const { storePrices } = require('./price-ingestion.cjs');

const sources = [
  { name: 'InfoBroiler', url: 'https://infobroiler.com/harga-ayam-broiler-hari-ini', type: 'harga livebird komunitas' },
  { name: 'Agric.id · Ayam broiler', url: 'https://agric.id/harga/ayam-broiler', type: 'harga produsen harian' },
  { name: 'Agric.id · Telur ayam', url: 'https://agric.id/harga/telur', type: 'harga produsen harian' }
];
const months = {
  januari: 1,
  februari: 2,
  maret: 3,
  april: 4,
  mei: 5,
  juni: 6,
  juli: 7,
  agustus: 8,
  september: 9,
  oktober: 10,
  november: 11,
  desember: 12
};
const isoDate = (value) => {
  const m = String(value)
    .toLowerCase()
    .match(/(\d{1,2})\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\s+(\d{4})/);
  return m && `${m[3]}-${String(months[m[2]]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
};
const rupiah = (value, ranges = false) => {
  const text = String(value);
  const match = text.match(/Rp\s*([\d.]+)/i);
  if (!match) return null;
  const range = text.slice(match.index + match[0].length).match(/^\s*[–—-]\s*(?:Rp\s*)?([\d.]+)/i);
  if (range && !ranges) return null;
  const a = Number(match[1].replace(/\./g, ''));
  const b = range ? Number(range[1].replace(/\./g, '')) : a;
  return a > 0 && b > 0 ? (a + b) / 2 : null;
};
function agric(html, commodity, url) {
  const $ = cheerio.load(html);
  const dataset = $('script[type="application/ld+json"]')
    .toArray()
    .map((e) => {
      try {
        return JSON.parse($(e).text());
      } catch {
        return null;
      }
    })
    .find((x) => x?.['@type'] === 'Dataset');
  const observed = dataset?.dateModified;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(observed || '') || observed > new Date().toISOString().slice(0, 10))
    throw Error('Tanggal dataset Agric tidak valid');
  const rows = [];
  const history = $('table').eq(0);
  history.find('tbody tr').each((_, tr) => {
    const cells = $(tr).find('th,td');
    const day = isoDate($(cells[0]).text());
    const price = rupiah($(cells[1]).text());
    if (day && price)
      rows.push({
        commodity,
        price,
        unit: 'kg',
        region: 'Indonesia · Peternak',
        price_type: 'produsen',
        source_name: commodity === 'telur' ? 'Agric.id · Telur ayam' : 'Agric.id · Ayam broiler',
        source_url: url,
        observed_at: day
      });
  });
  const regionTable = $('table').eq(1);
  regionTable.find('tbody tr').each((_, tr) => {
    const cells = $(tr).find('th,td');
    const place = $(cells[0]).find('a').first().text().trim();
    const province = $(cells[0]).find('div').first().text().trim();
    const priceText = $(cells[commodity === 'telur' ? 1 : 2]).text();
    if (commodity === 'telur' && /\/\s*(?:butir|ekor|pcs)\b/i.test(priceText)) return;
    const price = rupiah(priceText) || (commodity === 'telur' ? null : rupiah($(cells[1]).text()));
    if (place && price)
      rows.push({
        commodity,
        price,
        unit: 'kg',
        region: `${place} · ${province || 'Indonesia'}`,
        price_type: 'produsen',
        source_name: commodity === 'telur' ? 'Agric.id · Telur ayam' : 'Agric.id · Ayam broiler',
        source_url: url,
        observed_at: observed
      });
  });
  if (!rows.length) throw Error('Tidak menemukan baris harga Agric');
  return rows;
}
function infoBroiler(html, url) {
  const $ = cheerio.load(html);
  const text = $('body').text();
  const date = isoDate((text.match(/(?:Diperbarui|Data)\s*:?\s*[^\n]{0,40}?\d{1,2}\s+[A-Za-z]+\s+\d{4}/i) || [])[0]);
  if (!date) throw Error('Tanggal pembaruan InfoBroiler tidak ditemukan');
  const table = $('table')
    .toArray()
    .find((t) => $(t).find('thead').text().includes('Harga/kg'));
  if (!table) throw Error('Tabel livebird InfoBroiler tidak ditemukan');
  const rows = [];
  let area = '';
  let cityName = '';
  $(table)
    .find('tbody tr')
    .each((_, tr) => {
      const c = $(tr).find('th,td');
      if (c.length < 4) return;
      const group = $(c[0]).text().trim();
      if (group) area = group;
      const city = $(c[1]).text().trim();
      if (city) cityName = city;
      const bw = $(c[2]).text().trim();
      const price = rupiah($(c[3]).text());
      if (price && bw)
        rows.push({
          commodity: 'ayam-broiler',
          price,
          unit: 'kg',
          region: `${area || 'Indonesia'} · ${cityName || area} · BW ${bw}`,
          price_type: 'produsen',
          source_name: 'InfoBroiler',
          source_url: url,
          observed_at: date
        });
    });
  if (!rows.length) throw Error('Tidak menemukan baris harga livebird');
  return rows;
}
async function start(db) {
  for (const s of sources)
    await db.query(
      'INSERT INTO sources(name,type,url) VALUES($1,$2,$3) ON CONFLICT(name) DO UPDATE SET type=excluded.type,url=excluded.url',
      [s.name, s.type, s.url]
    );
  let busy = false;
  async function run() {
    if (busy) return;
    busy = true;
    try {
      for (const s of sources) {
        const started = Date.now();
        try {
          const html = await require('./safe-fetch.cjs').fetchText(s.url, {
            allowedHosts: s.name === 'InfoBroiler' ? ['infobroiler.com'] : ['agric.id'],
            maxBytes: 2 * 1024 * 1024,
            timeoutMs: 20000
          });
          const rows =
            s.name === 'InfoBroiler' ? infoBroiler(html, s.url) : agric(html, s.name.includes('Telur') ? 'telur' : 'ayam-broiler', s.url);
          const count = await storePrices(db, rows, s.name);
          await db.query('UPDATE sources SET last_success=now() WHERE name=$1', [s.name]);
          await db.query('INSERT INTO sync_logs(source_name,status,count) VALUES($1,$2,$3)', [s.name, 'berhasil', count]);
        } catch (e) {
          await db.query('INSERT INTO sync_logs(source_name,status,count,error) VALUES($1,$2,0,$3)', [
            s.name,
            'gagal',
            e.message.slice(0, 250)
          ]);
          console.error('Price sync failed:', s.name, e.message);
        }
      }
    } finally {
      busy = false;
    }
  }
  await run();
  setInterval(() => run().catch((e) => console.error('Community price sync failed:', e.message)), 60 * 60 * 1000).unref();
}
module.exports = { start, agric, infoBroiler };
