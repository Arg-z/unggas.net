const series = [
  {
    id: 'PPOULTUSDM',
    name: 'Harga unggas global',
    unit: 'sen AS per pound',
    apiUnit: 'U.S. Cents per Pound',
    provider: 'International Monetary Fund',
    decimals: 2
  },
  {
    id: 'APU0000708111',
    name: 'Harga telur Grade A ukuran besar di kota-kota AS',
    unit: 'dolar AS per lusin',
    apiUnit: 'U.S. Dollars',
    provider: 'U.S. Bureau of Labor Statistics',
    decimals: 3
  },
  {
    id: 'PMAIZMTUSDM',
    name: 'Harga jagung global',
    unit: 'dolar AS per ton metrik',
    apiUnit: 'U.S. Dollars per Metric Ton',
    provider: 'International Monetary Fund',
    decimals: 2
  }
];
const number = (value, decimals = 2) =>
  new Intl.NumberFormat('id-ID', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
const month = (value) => new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(value));
const slugify = (value) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function compose(config, metadata, data, fetchedAt) {
  if (metadata.id !== config.id || metadata.frequency !== 'Monthly' || metadata.units !== config.apiUnit)
    throw Error('Metadata seri tidak sesuai: ' + config.id);
  const observations = data.observations.filter((o) => o.value !== '.').slice(0, 2);
  if (observations.length !== 2) throw Error('Dua observasi diperlukan: ' + config.id);
  for (const o of observations) {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(o.date) ||
      !Number.isFinite(Number(o.value)) ||
      Number(o.value) <= 0 ||
      new Date(o.date) > new Date(fetchedAt)
    )
      throw Error('Observasi tidak valid: ' + config.id);
  }
  const [latest, previous] = observations;
  const expected = new Date(previous.date);
  expected.setUTCMonth(expected.getUTCMonth() + 1);
  if (expected.toISOString().slice(0, 10) !== latest.date) throw Error('Periode pembanding tidak berurutan: ' + config.id);
  const current = Number(latest.value),
    before = Number(previous.value);
  const change = ((current - before) / before) * 100;
  const direction = change > 0 ? 'naik' : change < 0 ? 'turun' : 'tetap';
  const period = month(latest.date),
    priorPeriod = month(previous.date);
  const sourceUrl = 'https://fred.stlouisfed.org/series/' + config.id;
  let title, summary, interpretation, extra;
  if (config.id === 'APU0000708111') {
    title = `Harga telur AS tercatat US$${number(current)} per lusin pada ${period}`;
    summary = `Data BLS melalui FRED mencatat telur Grade A ukuran besar di kota-kota AS sebesar US$${number(current)} per lusin pada ${period}. Angka ini merupakan harga rata-rata bulanan di AS.`;
    interpretation =
      'Seri ini memberi konteks tentang tingkat harga telur eceran di Amerika Serikat. Cakupannya adalah telur putih Grade A ukuran besar yang dijual per lusin, sehingga spesifikasi produk dan jalur penjualannya perlu diperhatikan ketika membaca angka.';
    extra =
      'BLS menjelaskan bahwa seri harga rata-rata lebih tepat untuk membaca tingkat harga pada suatu bulan. Indeks CPI pada kategori terkait lebih sesuai untuk mengukur perubahan harga dari waktu ke waktu. Karena itu, dua nilai dalam tabel ini tidak kami sebut sebagai laju inflasi telur.';
  } else {
    title = `${config.name} ${direction}${change === 0 ? '' : ' ' + number(Math.abs(change)) + '%'} pada ${period}`;
    summary = `Patokan IMF melalui FRED mencatat ${config.name.toLowerCase()} sebesar ${number(current)} ${config.unit} pada ${period}, ${direction}${change === 0 ? '' : ' ' + number(Math.abs(change)) + '%'} dibandingkan ${priorPeriod}.`;
    interpretation =
      config.id === 'PMAIZMTUSDM'
        ? 'Pergerakan patokan jagung dunia dapat dipakai sebagai bahan pemeriksaan biaya bahan baku pakan. Dalam pengadaan di Indonesia, peternak tetap perlu melihat penawaran pemasok, asal bahan, kurs, ongkos pengiriman, dan komposisi ransum. Angka global saja belum menunjukkan perubahan harga pakan yang dibayar kandang.'
        : 'Patokan unggas dunia membantu membaca konteks pasar lintas negara. Angka tersebut tidak mewakili transaksi ayam hidup pada tingkat peternak Indonesia. Perbedaan produk, mata rantai penjualan, dan lokasi membuat arah pergerakannya tidak boleh langsung diterapkan pada harga kandang.';
    extra =
      'Persentase dihitung oleh unggas.net dari dua observasi bulanan berurutan: nilai terbaru dikurangi nilai bulan sebelumnya, dibagi nilai bulan sebelumnya, lalu dikalikan 100. Pembulatan dilakukan setelah perhitungan. Perbandingan ini tidak membuktikan penyebab perubahan, ataupun memastikan arahnya berlanjut pada bulan berikutnya.';
  }
  const blocks = [
    {
      type: 'paragraph',
      text: `${config.provider} melalui FRED mencatat ${config.name.toLowerCase()} sebesar ${number(current, config.decimals)} ${config.unit} pada ${period}. Observasi ${priorPeriod} berada di ${number(before, config.decimals)} ${config.unit}. Kedua angka merupakan data bulanan dan belum disesuaikan secara musiman.`
    },
    { type: 'heading', text: 'Dua periode yang dibandingkan' },
    {
      type: 'table',
      caption: config.name + ' · ' + config.unit,
      rows: [
        { period: priorPeriod, value: number(before, config.decimals) },
        { period, value: number(current, config.decimals) }
      ]
    },
    { type: 'heading', text: 'Cara membaca data' },
    { type: 'paragraph', text: extra },
    { type: 'heading', text: 'Konteks untuk peternak Indonesia' },
    { type: 'paragraph', text: interpretation },
    {
      type: 'paragraph',
      text: 'Data ini tidak digunakan sebagai harga harian pada dashboard unggas.net. Perbandingan dengan Indonesia memerlukan kesesuaian periode, satuan, jenis produk, dan tingkat harga. Konversi mata uang saja tidak menghilangkan perbedaan tersebut.'
    },
    { type: 'heading', text: 'Periode data dan penerbitan analisis' },
    {
      type: 'paragraph',
      text: `Analisis ini menggunakan observasi terakhir yang tersedia saat data diambil, yaitu ${period}. Tanggal terbit tulisan berbeda dari periode pengamatan. Angka ini bukan kutipan perdagangan hari ini dan dapat direvisi oleh penyedia data.`
    }
  ];
  return {
    title,
    summary,
    slug: slugify(`analisis-fred-${config.name}-${period}`),
    stableId: `fred:${config.id}:${latest.date}`,
    blocks,
    sourceUrl,
    snapshot: {
      series_id: config.id,
      series_name: metadata.title,
      provider: config.provider,
      unit: config.unit,
      original_unit: metadata.units,
      frequency: metadata.frequency,
      seasonal_adjustment: metadata.seasonal_adjustment,
      source_last_updated: metadata.last_updated,
      fetched_at: fetchedAt,
      reference_period: latest.date,
      observations,
      calculated_change_percent: change,
      source_url: sourceUrl
    }
  };
}

// Skema artikel dikelola terpusat di schema.cjs; fungsi ini tetap tersedia untuk script penerbit.
const schema = (db) => require('./schema.cjs').ensureArticles(db);

async function publish(db, reports) {
  const client = await db.connect();
  const results = [];
  try {
    await client.query('BEGIN');
    for (const r of reports) {
      const { rows } = await client.query(
        `INSERT INTO articles(title,slug,normalized_title,summary,source_name,article_url,published_at,category,source_scope,language,content_kind,content_blocks,data_snapshot)
        VALUES($1,$2,$3,$4,'unggas.net · Analisis FRED',$5,now(),'pasar','internasional','id','analisis_data',$6,$7)
        ON CONFLICT(normalized_title) DO NOTHING RETURNING id`,
        [r.title, r.slug, r.stableId, r.summary, 'urn:unggas:' + r.stableId, JSON.stringify(r.blocks), JSON.stringify(r.snapshot)]
      );
      let id;
      if (rows.length) {
        id = rows[0].id;
        await client.query('UPDATE articles SET article_url=$1 WHERE id=$2', [
          'https://unggas.net/berita/artikel/' + id + '/' + r.slug,
          id
        ]);
      } else {
        id = (await client.query('SELECT id FROM articles WHERE normalized_title=$1', [r.stableId])).rows[0].id;
      }
      results.push({ id, title: r.title, url: 'https://unggas.net/berita/artikel/' + id + '/' + r.slug, created: rows.length === 1 });
      await client.query(
        `INSERT INTO sources(name,type,url,last_success) VALUES($1,'data untuk analisis',$2,now())
        ON CONFLICT(name) DO UPDATE SET last_success=excluded.last_success`,
        ['FRED · ' + r.snapshot.series_id, r.sourceUrl]
      );
    }
    await client.query('INSERT INTO sync_logs(source_name,status,count) VALUES($1,$2,$3)', [
      'FRED · bahan analisis',
      'berhasil',
      results.filter((r) => r.created).length
    ]);
    await client.query('COMMIT');
    return results;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

function register({ app, db, layout, heading, esc, date, articleRows }) {
  app.get('/berita/artikel/:id/:slug', async (req, res, next) => {
    if (!require('./validation.cjs').validId(req.params.id)) return next();
    const {
      rows: [a]
    } = await db.query('SELECT * FROM articles WHERE id=$1 AND visible=true', [req.params.id]);
    req.loadedArticle = a || null;
    if (!a || a.content_kind !== 'analisis_data') return next();
    if (req.params.slug !== a.slug) return res.redirect(301, '/berita/artikel/' + a.id + '/' + a.slug);
    const s = a.data_snapshot;
    const body = a.content_blocks
      .map((b) => {
        if (b.type === 'heading') return `<h2>${esc(b.text)}</h2>`;
        if (b.type === 'table')
          return `<div class="table-scroll" role="region" aria-label="${esc(b.caption)}" tabindex="0"><table><caption>${esc(b.caption)}</caption><thead><tr><th scope="col">Periode data</th><th scope="col">Nilai</th></tr></thead><tbody>${b.rows.map((r) => `<tr><td>${esc(r.period)}</td><td>${esc(r.value)}</td></tr>`).join('')}</tbody></table></div>`;
        return `<p>${esc(b.text)}</p>`;
      })
      .join('');
    const related = await db.query(
      "SELECT id,title,slug,summary,source_name,published_at,category,source_scope,language,content_kind FROM articles WHERE visible=true AND category='pasar' AND id<>$1 ORDER BY published_at DESC,id DESC LIMIT 3",
      [a.id]
    );
    res.send(
      layout(
        a.title,
        `<a class="breadcrumb" href="/berita/pasar">Berita / Pasar</a><article class="article" lang="id">
      ${heading('Analisis data · Internasional', esc(a.title), esc(a.summary))}
      <p class="byline">unggas.net · Analisis data · Bahasa Indonesia · Terbit ${date(a.published_at)}</p>
      <p class="empty note">Periode observasi: <strong>${esc(month(s.reference_period))}</strong>. Data bulanan; berbeda dari harga pasar hari ini.</p>
      ${body}
      <section class="guide-sources"><h2>Sumber dan jejak data</h2><p>${esc(s.provider)}, melalui FRED, Federal Reserve Bank of St. Louis. Seri <strong>${esc(s.series_id)}</strong>.</p>
      <p>Data diambil ${date(s.fetched_at)}. Waktu pembaruan seri menurut FRED: ${esc(s.source_last_updated)}.</p>
      <a class="button" href="${esc(s.source_url)}" rel="noopener noreferrer">Lihat seri asli di FRED ↗</a>
      <p class="note">Angka dan persentase diolah oleh unggas.net. Sumber data tidak menyiratkan dukungan terhadap interpretasi dalam tulisan ini.</p></section>
      </article><section class="section"><h2>Berita pasar terkait</h2>${articleRows(related.rows)}</section>`,
        req.path
      )
    );
  });
}

module.exports = { series, compose, schema, publish, register };
