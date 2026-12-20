const definitions = [
  {
    id: 'PPOULTUSDM',
    name: 'Unggas global',
    provider: 'International Monetary Fund',
    region: 'Global',
    unit: 'sen AS per pound',
    expectedUnit: 'U.S. Cents per Pound'
  },
  {
    id: 'PMAIZMTUSDM',
    name: 'Jagung global',
    provider: 'International Monetary Fund',
    region: 'Global',
    unit: 'dolar AS per ton metrik',
    expectedUnit: 'U.S. Dollars per Metric Ton'
  },
  {
    id: 'PSMEAUSDM',
    name: 'Bungkil kedelai global',
    provider: 'International Monetary Fund',
    region: 'Global',
    unit: 'dolar AS per ton metrik',
    expectedUnit: 'U.S. Dollars per Metric Ton'
  },
  {
    id: 'PSOYBUSDM',
    name: 'Biji kedelai global',
    provider: 'International Monetary Fund',
    region: 'Global',
    unit: 'dolar AS per ton metrik',
    expectedUnit: 'U.S. Dollars per Metric Ton'
  },
  {
    id: 'APU0000708111',
    name: 'Telur Grade A ukuran besar AS',
    provider: 'U.S. Bureau of Labor Statistics',
    region: 'Amerika Serikat',
    unit: 'dolar AS per lusin',
    expectedUnit: 'U.S. Dollars'
  },
  {
    id: 'APU0000706111',
    name: 'Ayam segar utuh AS',
    provider: 'U.S. Bureau of Labor Statistics',
    region: 'Amerika Serikat',
    unit: 'dolar AS per pound',
    expectedUnit: 'U.S. Dollars'
  }
];
// Skema seri pasar dikelola terpusat di schema.cjs; fungsi ini tetap tersedia untuk script pengumpul data.
const schema = (db) => require('./schema.cjs').ensureMarket(db);
const format = (value) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 }).format(Number(value));
const month = (value) => new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(value));
function chart(rows, esc) {
  if (rows.length < 2) return '<p>Grafik memerlukan sedikitnya dua pengamatan.</p>';
  const data = [...rows].reverse();
  const min = Math.min(...data.map((r) => +r.value)),
    max = Math.max(...data.map((r) => +r.value));
  const first = +new Date(data[0].period),
    last = +new Date(data.at(-1).period);
  const path = data
    .map((r, i) => {
      const previousMonth = i ? new Date(data[i - 1].period) : null;
      if (previousMonth) previousMonth.setUTCMonth(previousMonth.getUTCMonth() + 1);
      const contiguous = previousMonth && +previousMonth === +new Date(r.period);
      return `${contiguous ? 'L' : 'M'}${60 + ((+new Date(r.period) - first) / (last - first || 1)) * 700},${180 - ((+r.value - min) / (max - min || 1)) * 135}`;
    })
    .join(' ');
  return `<figure><figcaption>Dari ${format(data[0].value)} pada ${month(data[0].period)} menjadi ${format(data.at(-1).value)} pada ${month(data.at(-1).period)}.</figcaption><svg class="market-chart" viewBox="0 0 820 235" role="img" aria-labelledby="market-chart-title"><title id="market-chart-title">Histori bulanan ${esc(month(data[0].period))} sampai ${esc(month(data.at(-1).period))}</title><path d="M60 195H790" stroke="#d9d9d9"/><path d="${path}" stroke="#111" stroke-width="2" fill="none"/><text x="60" y="220">${esc(month(data[0].period))}</text><text x="590" y="220">${esc(month(data.at(-1).period))}</text><text x="60" y="24">Tertinggi ${format(max)} · Terendah ${format(min)}</text></svg></figure>`;
}
function register({ app, db, layout, heading, esc, date }) {
  app.get(['/harga/internasional', '/harga/internasional/:id'], async (req, res) => {
    const { rows: series } = await db.query('SELECT * FROM market_series ORDER BY id');
    const id = String(req.params.id || req.query.seri || 'PPOULTUSDM');
    const selected = series.find((s) => s.id === id);
    if (!selected) {
      if (req.params.id || req.query.seri)
        return res
          .status(404)
          .send(layout('Seri tidak ditemukan', heading('404', 'Seri data tidak ditemukan'), req.path, { noindex: true, type: 'website' }));
      return res.send(
        layout(
          'Data pasar internasional',
          `${heading('Data bulanan · FRED', 'Pasar unggas dan bahan baku internasional', 'Telusuri patokan unggas, jagung, kedelai, serta harga eceran ayam dan telur AS.')}<p class="note">Data pasar internasional belum tersedia. Seri akan muncul setelah pengumpulan FRED dijalankan.</p><p><a class="button" href="/harga">← Harga pasar Indonesia</a></p>`,
          req.path
        )
      );
    }
    const limit = req.query.bulan === '36' ? 36 : 12;
    const { rows } = await db.query(
      "SELECT series_id,to_char(period,'YYYY-MM-DD') AS period,value,original_value,collected_at FROM market_observations WHERE series_id=$1 ORDER BY period DESC LIMIT $2",
      [id, limit]
    );
    const {
      rows: [stats]
    } = await db.query('SELECT count(*)::int observations,count(DISTINCT series_id)::int series FROM market_observations');
    res.send(
      layout(
        'Data pasar internasional',
        `${heading('Data bulanan · FRED', 'Pasar unggas dan bahan baku internasional', 'Telusuri patokan unggas, jagung, kedelai, serta harga eceran ayam dan telur AS. Setiap seri menggunakan wilayah dan satuan aslinya.')}
      <p><a href="/harga">← Harga pasar Indonesia</a> · <a href="/berita?q=FRED">Baca analisis data FRED ↗</a></p>
      <p class="note">${stats.series} seri · ${stats.observations} pengamatan bulanan tersimpan.</p>
      <form class="admin-form" method="get" action="/harga/internasional"><label>Seri data<select name="seri">${series.map((s) => `<option value="${esc(s.id)}" ${id === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label><label>Jumlah pengamatan<select name="bulan"><option value="12" ${limit === 12 ? 'selected' : ''}>12 observasi terakhir</option><option value="36" ${limit === 36 ? 'selected' : ''}>36 observasi terakhir</option></select></label><button>Tampilkan seri</button></form>
      <section class="section"><div class="section-head"><h2>${esc(selected.name)}</h2></div>
      ${rows[0] ? `<p class="lead"><strong>${format(rows[0].value)} ${esc(selected.unit)}</strong> · Periode ${month(rows[0].period)}</p>` : '<p>Data belum tersedia.</p>'}
      <p class="note">Wilayah: ${esc(selected.region)}. Frekuensi: bulanan. Data diambil ${date(selected.fetched_at)}. Waktu pembaruan seri: ${esc(selected.metadata.last_updated)}.</p>
      ${chart(rows, esc)}
      <div class="table-scroll" role="region" aria-label="Tabel data pasar internasional" tabindex="0"><table><caption>${esc(selected.name)} · ${esc(selected.unit)}</caption><thead><tr><th scope="col">Periode pengamatan</th><th scope="col">Nilai</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${month(r.period)}</td><td>${format(r.value)}</td></tr>`).join('')}</tbody></table></div>
      <p class="note">Sumber asli: ${esc(selected.provider)}, melalui FRED, Federal Reserve Bank of St. Louis. <a href="${esc(selected.source_url)}" rel="noopener noreferrer">Buka seri ${esc(selected.id)} ↗</a></p>
      <p class="note">Nilai ini bukan harga harian Indonesia. Data yang tidak tersedia tidak diisi dengan perkiraan; grafik diputus pada bulan yang hilang. Seri dapat direvisi oleh sumber. Seri harga rata-rata BLS menggambarkan tingkat harga, bukan indeks inflasi.</p></section>`,
        req.path
      )
    );
  });
}
module.exports = { definitions, schema, register };
