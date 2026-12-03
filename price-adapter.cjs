const cheerio = require('cheerio');
const sourceName = 'SIMBOK Disperindag Kebumen';
const url = 'https://simbok.kebumenkab.go.id/web_v2/detail/cVNQNU1BYUZuUmFyVFFFbnlkVkpSUT09';
function extract(html) {
  const $ = cheerio.load(html);
  const script = $('script')
    .map((i, e) => $(e).html())
    .get()
    .find((t) => t.includes("Highcharts.chart('chart'"));
  if (!script) throw Error('Grafik histori tidak ditemukan; format sumber berubah');
  const dates = [...((script.match(/categories:\s*\[([\s\S]*?)\]/) || [])[1]?.matchAll(/'(\d{2})-(\d{2})-(\d{4})'/g) || [])].map(
    (m) => `${m[3]}-${m[2]}-${m[1]}`
  );
  if (!dates.length) throw Error('Tanggal histori tidak ditemukan');
  const series = [...script.matchAll(/name:\s*'([^']+)'\s*,\s*data:\s*\[([\d\s,.]+)\]/g)];
  const rows = [];
  for (const m of series) {
    const values = m[2]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map(Number);
    if (values.length !== dates.length) throw Error('Panjang seri harga tidak sesuai tanggal');
    values.forEach((v, i) => {
      if (v > 0 && v < 1e7 && new Date(dates[i]) <= new Date()) rows.push({ price: v, observed_at: dates[i], region: 'Kebumen · ' + m[1] });
    });
  }
  if (!rows.length) throw Error('Sumber belum memiliki nilai harga positif');
  return rows;
}
module.exports = {
  extract,
  url,
  sourceName,
  start: async function (db) {
    let running = false;
    await require('./schema.cjs').ensurePrices(db);
    await db.query('INSERT INTO sources(name,type,url) VALUES($1,$2,$3) ON CONFLICT(name) DO NOTHING', [
      sourceName,
      'harga konsumen daerah',
      url
    ]);
    async function run() {
      if (running) return;
      running = true;
      let count = 0;
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(25000) });
        if (!r.ok) throw Error('HTTP ' + r.status);
        const rows = extract(await r.text());
        for (const row of rows) {
          const r = await db.query(
            `INSERT INTO prices(commodity,price,unit,region,price_type,source_name,source_url,observed_at) VALUES('telur',$1,'kg',$2,'konsumen',$3,$4,$5) ON CONFLICT(commodity,region,price_type,source_name,observed_at) DO UPDATE SET price=excluded.price,collected_at=now() WHERE prices.price<>excluded.price`,
            [row.price, row.region, sourceName, url, row.observed_at]
          );
          count += r.rowCount;
        }
        await db.query('UPDATE sources SET last_success=now() WHERE name=$1', [sourceName]);
        await db.query('INSERT INTO sync_logs(source_name,status,count) VALUES($1,$2,$3)', [sourceName, 'berhasil', count]);
      } catch (e) {
        await db.query('INSERT INTO sync_logs(source_name,status,count,error) VALUES($1,$2,$3,$4)', [
          sourceName,
          'gagal',
          count,
          e.message.slice(0, 250)
        ]);
      } finally {
        running = false;
      }
    }
    await run();
    setInterval(run, 60 * 60 * 1000).unref();
  }
};
