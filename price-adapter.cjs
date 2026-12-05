const cheerio = require('cheerio');
const { calendarDate, todayWib } = require('./validation.cjs');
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
  if (!dates.length || dates.some((d) => !calendarDate(d) || d > todayWib()) || new Set(dates).size !== dates.length)
    throw Error('Tanggal histori tidak valid');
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
      const started = Date.now();
      const { metrics } = require('./monitoring.cjs');
      try {
        const rows = extract(await require('./safe-fetch.cjs').fetchText(url));
        count = await require('./price-ingestion.cjs').storePrices(
          db,
          rows.map((row) => ({
            ...row,
            commodity: 'telur',
            unit: 'kg',
            price_type: 'konsumen',
            source_name: sourceName,
            source_url: url
          })),
          sourceName
        );
        metrics.ingestion(sourceName, 'berhasil', count, Date.now() - started);
      } catch (e) {
        metrics.ingestion(sourceName, 'gagal', 0, Date.now() - started);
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
    setInterval(() => run().catch((error) => console.error('SIMBOK sync failed:', error.code || error.name)), 60 * 60 * 1000).unref();
  }
};
