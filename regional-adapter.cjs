const cheerio = require('cheerio');
const configs = [
  {
    commodity: 'telur',
    title: 'Telur Ayam Ras',
    name: 'TPID Pekanbaru · Telur ayam ras',
    url: 'https://tpid.pekanbaru.go.id/tpid/komoditas/telur-ayam-ras-11?satuan=1'
  },
  {
    commodity: 'daging-ayam-ras',
    title: 'Daging Ayam Ras',
    name: 'TPID Pekanbaru · Daging ayam ras',
    url: 'https://tpid.pekanbaru.go.id/tpid/komoditas/daging-ayam-ras-10'
  }
];
const months = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, jun: 6, jul: 7, agu: 8, agt: 8, sep: 9, okt: 10, nov: 11, des: 12 };
const iso = (year, month, day) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
const text = (value) => value.replace(/\s+/g, ' ').trim();
function rupiah(value) {
  const match = value.match(/^Rp\s*([\d.]+)$/);
  if (!match) return null;
  const result = Number(match[1].replace(/\./g, ''));
  return result > 0 && result < 10000000 ? result : null;
}
function extract(html, config) {
  const $ = cheerio.load(html);
  if (text($('h1').text()).toLowerCase() !== config.title.toLowerCase()) throw Error('Komoditas sumber berbeda dari adapter');
  $('script:not([type="application/json"]),style').remove();
  const headingDate = text($('body').text()).match(/Data tanggal:\s*\p{L}+,\s*(\d{1,2})\s+(\p{L}+)\s+(\d{4})/u);
  if (!headingDate) throw Error('Tanggal sumber tidak ditemukan');
  const monthNumber = months[headingDate[2].toLowerCase().slice(0, 3)];
  if (!monthNumber) throw Error('Bulan sumber tidak dikenal');
  const observedAt = iso(Number(headingDate[3]), monthNumber, Number(headingDate[1]));
  if (new Date(observedAt) > new Date()) throw Error('Tanggal sumber berada di masa depan');
  const snap = $('[wire\\:snapshot]')
    .toArray()
    .map((e) => JSON.parse($(e).attr('wire:snapshot')))
    .find((s) => s.data?.compareDateA);
  if (!snap || snap.data.selectedSatuanId !== 1) throw Error('Satuan sumber harus kilogram');
  const yesterday = new Date(observedAt);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const rows = new Map();
  function add(market, date, price) {
    if (price === null || !Number.isFinite(price) || price <= 0 || new Date(date) > new Date(observedAt)) return;
    const region = 'Pekanbaru · ' + market;
    const key = region + ':' + date;
    const record = {
      commodity: config.commodity,
      region,
      observed_at: date,
      price,
      unit: 'kg',
      price_type: 'konsumen',
      source_name: config.name,
      source_url: config.url
    };
    if (rows.has(key) && Math.abs(rows.get(key).price - price) > 0.02) throw Error('Nilai dua tabel sumber tidak konsisten: ' + key);
    rows.set(key, record);
  }
  let found = false;
  for (const table of $('table').toArray()) {
    const header = text($(table).find('thead').text());
    if (/Harga Hari Ini Harga Kemarin/.test(header)) {
      found = true;
      for (const tr of $(table).find('tbody tr').toArray()) {
        const cells = $(tr)
          .find('td')
          .map((i, td) => text($(td).text()))
          .get();
        if (cells.length < 4) continue;
        add(cells[0], observedAt, rupiah(cells[2]));
        add(cells[0], yesterday.toISOString().slice(0, 10), rupiah(cells[3]));
      }
    } else if (/Harga \(/.test(header) && snap.data.compareDateA === observedAt && /^\d{4}-\d{2}-\d{2}$/.test(snap.data.compareDateB)) {
      for (const tr of $(table).find('tbody tr').toArray()) {
        const cells = $(tr)
          .find('td')
          .map((i, td) => text($(td).text()))
          .get();
        if (cells.length < 4) continue;
        add(cells[0], snap.data.compareDateB, rupiah(cells[2]));
        add(cells[0], observedAt, rupiah(cells[3]));
      }
    }
  }
  const payload = $('[x-ref="chartPayload"]').text().trim();
  if (payload) {
    const chart = JSON.parse(payload);
    if (chart.mode === 'kota') {
      for (const series of chart.series || []) {
        if (!/^rata-rata kota$/i.test(series.name) || series.data.length !== chart.dates.length) continue;
        chart.dates.forEach((label, i) => {
          const match = label.match(/^(\d{1,2})\s+(\p{L}+)$/u);
          if (!match || !months[match[2].toLowerCase().slice(0, 3)]) throw Error('Label grafik tidak dikenal');
          let year = Number(headingDate[3]);
          let date = iso(year, months[match[2].toLowerCase().slice(0, 3)], Number(match[1]));
          if (date > observedAt) date = iso(--year, months[match[2].toLowerCase().slice(0, 3)], Number(match[1]));
          if ((new Date(observedAt) - new Date(date)) / 86400000 > 31) throw Error('Rentang grafik di luar periode yang diharapkan');
          if (series.data[i] !== null) add('Rata-rata kota (sumber TPID)', date, Number(series.data[i]));
        });
      }
    }
  }
  if (!found || !rows.size) throw Error('Tidak ada tabel harga pasar yang valid');
  return { observedAt, rows: [...rows.values()] };
}

async function start(db) {
  let running = false;
  for (const c of configs)
    await db.query(`INSERT INTO sources(name,type,url) VALUES($1,'harga konsumen daerah',$2) ON CONFLICT(name) DO NOTHING`, [
      c.name,
      c.url
    ]);
  async function run() {
    if (running) return;
    running = true;
    try {
      for (const c of configs) {
        try {
          const response = await fetch(c.url, { signal: AbortSignal.timeout(25000) });
          if (!response.ok) throw Error('HTTP ' + response.status);
          const { rows } = extract(await response.text(), c);
          const client = await db.connect();
          let count = 0;
          try {
            await client.query('BEGIN');
            for (const r of rows) {
              const result = await client.query(
                `INSERT INTO prices(commodity,price,unit,region,price_type,source_name,source_url,observed_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8)
                ON CONFLICT(commodity,region,price_type,source_name,observed_at) DO UPDATE SET price=excluded.price,collected_at=now() WHERE prices.price<>excluded.price`,
                [r.commodity, r.price, r.unit, r.region, r.price_type, r.source_name, r.source_url, r.observed_at]
              );
              count += result.rowCount;
            }
            await client.query('UPDATE sources SET last_success=now() WHERE name=$1', [c.name]);
            await client.query('INSERT INTO sync_logs(source_name,status,count) VALUES($1,$2,$3)', [c.name, 'berhasil', count]);
            await client.query('COMMIT');
          } catch (e) {
            await client.query('ROLLBACK');
            throw e;
          } finally {
            client.release();
          }
        } catch (e) {
          await db.query('INSERT INTO sync_logs(source_name,status,count,error) VALUES($1,$2,0,$3)', [
            c.name,
            'gagal',
            e.message.slice(0, 250)
          ]);
        }
      }
    } finally {
      running = false;
    }
  }
  await run();
  setInterval(run, 60 * 60 * 1000).unref();
}
module.exports = { configs, extract, start };
