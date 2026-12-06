// Homepage presentation only: no database access or external requests.
function renderHome({ rows, regions, prices, guides, articleRows, esc, date }) {
  const [lead, ...latest] = rows;
  const headline = lead
    ? `<article class="lead-story"><p class="eyebrow">${esc(lead.category)} · Berita utama</p><h1 lang="${esc(lead.language || 'id')}"><a href="/berita/artikel/${lead.id}/${esc(lead.slug)}">${esc(lead.title)}</a></h1><p class="lead">${esc(lead.summary)}</p><p class="byline">${esc(lead.source_name)} · ${date(lead.published_at)}</p></article>`
    : '<div class="lead-story"><p class="eyebrow">Berita · Harga · Panduan</p><h1>Informasi perunggasan Indonesia.</h1><p class="lead">Ikuti perkembangan industri dan harga pasar dari sumber yang jelas.</p></div>';
  return `<div class="edition"><span>Portal perunggasan Indonesia</span><span>${date(new Date())} · WIB</span></div>
  <section class="frontpage" aria-label="Berita utama">
    ${headline}
    <div class="frontpage-latest"><div class="section-head"><h2>Terbaru</h2><a href="/berita">Semua berita →</a></div>${articleRows(latest.slice(0, 3))}</div>
  </section>
  <section class="section market-section"><div class="section-head"><h2>Harga pasar</h2><a href="/harga">Semua harga →</a></div>${regions}${prices}<p class="note">Harga mengikuti tanggal, wilayah, satuan, dan tipe harga dari sumber. <a href="/tentang-data">Sumber & metode</a>.</p></section>
  <div class="editorial-grid"><section class="section"><div class="section-head"><h2>Kabar lainnya</h2><a href="/berita">Indeks berita →</a></div>${latest.length > 3 ? articleRows(latest.slice(3)) : '<p class="note">Temukan berita lainnya di indeks berita.</p>'}</section>
  <aside class="editorial-aside"><p class="eyebrow">Referensi peternak</p><h2>Data yang dapat ditelusuri.</h2><p>Setiap harga disertai sumber, wilayah, satuan, dan tanggal pencatatan.</p><a href="/tentang-data">Kenali sumber data →</a><div class="aside-rule"></div><h3>Baru mulai beternak?</h3><p>Kenali jenis unggas dan langkah awal pemeliharaan.</p><a href="/apa-itu-unggas">Apa itu unggas →</a></aside></div>
  <section class="section"><div class="section-head"><h2>Pengetahuan di kandang</h2><a href="/panduan">Semua panduan →</a></div>${guides}</section>`;
}
module.exports = { renderHome };
