function priceUrl(slug, city, days, market) {
  const query = new URLSearchParams();
  if (city) query.set('daerah', city);
  if (market) query.set('pasar', market);
  if (days === 7) query.set('hari', '7');
  return '/harga' + (slug ? '/' + slug : '') + (query.size ? '?' + query.toString() : '');
}

module.exports = function ({ app, db, commodities, layout, heading, esc, date, money, makeChart }) {
  app.get(['/harga', '/harga/:slug'], async (req, res, next) => {
    const item = commodities.find(([key]) => key === req.params.slug);
    if (req.params.slug && !item && req.params.slug !== 'riwayat') return next();
    const slug = item?.[0] || '';
    const days = req.query.hari === '7' ? 7 : 30;
    const market = String(req.query.pasar || '');
    const { rows: areas } = await require('./price-cache.cjs').areas(db);
    const city = String(req.query.daerah || areas.find((row) => row.region === market)?.city || '');
    const cities = [...new Set(areas.map((row) => row.city))];
    const matches = areas.filter((row) => (!city || row.city === city) && (!slug || row.commodity === slug));
    const markets = [...new Set(matches.map((row) => row.region))];
    if ((city && !cities.includes(city)) || (market && !markets.includes(market))) {
      return res
        .status(400)
        .send(
          layout(
            'Pilihan tidak tersedia',
            heading('Harga', 'Pilihan pasar tidak tersedia') + '<a class="button" href="/harga">Pilih daerah lain</a>',
            req.path
          )
        );
    }

    const where = `WHERE ($1 = '' OR commodity = $1)
      AND ($2 = '' OR split_part(region, ' · ', 1) = $2) AND ($3 = '' OR region = $3)`;
    const params = [slug, city, market];
    const [{ rows: latest }, { rows: historyRows }] = await Promise.all([
      db.query(
        `SELECT DISTINCT ON (commodity, split_part(region, ' · ', 1)) * FROM prices ${where}
        ORDER BY commodity, split_part(region, ' · ', 1), observed_at DESC,
        (region LIKE '%Rata-rata kota%') DESC, id DESC`,
        params
      ),
      db.query(
        `SELECT * FROM prices ${where} AND observed_at > (now() AT TIME ZONE 'Asia/Jakarta')::date - $4::int
        ORDER BY observed_at DESC, id DESC LIMIT 501`,
        [...params, days]
      )
    ]);
    const truncated = historyRows.length > 500;
    const rows = historyRows.slice(0, 500);
    const name = (key) => commodities.find(([k]) => k === key)?.[1] || key;
    const current = (active) => (active ? ' aria-current="true"' : '');
    const link = (url, label, active) => `<a href="${esc(url)}"${current(active)}>${esc(label)}</a>`;
    const areaLinks = [
      link(priceUrl(slug, '', days), 'Semua daerah', !city),
      ...cities.map((c) => link(priceUrl(slug, c, days), c, city === c))
    ].join('');
    const commodityLinks = [
      link(priceUrl('', city, days), 'Semua komoditas', !slug),
      ...commodities.map(([key, label]) => link(priceUrl(key, city, days), label, key === slug))
    ].join('');
    const label = item ? item[1] : 'perunggasan';
    const title = item ? `Harga ${item[1]} terbaru per ${item[2]} dan daerah` : 'Harga perunggasan';
    const headingTitle = item ? `Harga ${item[1].replace(/^[A-Z][a-z]+/, (word) => word.toLowerCase())} terbaru` : title;
    const summaryCards = (items) =>
      items
        .map(
          (r) => `<article class="quote"><h3>${esc(name(r.commodity))}</h3>
      <p class="quote-value">Rp ${money(r.price)} <small>/ ${esc(r.unit)}</small></p>
      <p>${esc(r.region)}</p><small>${date(r.observed_at)} · Harga ${esc(r.price_type)}</small>
      <a href="${esc(priceUrl(r.commodity, r.region.split(' · ')[0], days, r.region))}#riwayat">Riwayat pasar →</a></article>`
        )
        .join('');
    const tableRows = rows
      .map(
        (r) => `<tr><td>${date(r.observed_at)}</td><td>${esc(name(r.commodity))}</td>
      <td>Rp ${money(r.price)} / ${esc(r.unit)}</td><td>${esc(r.region)} / ${esc(r.price_type)}</td>
      <td><a href="${esc(r.source_url)}" rel="noopener">${esc(r.source_name)} ↗</a></td></tr>`
      )
      .join('');
    const chartMarket = market || rows.find((r) => r.region.includes('Rata-rata kota'))?.region || rows[0]?.region;
    const filterSummary = `Filter: ${label} · ${city || 'Semua daerah'}`;
    const historyOpen = req.query.pasar !== undefined || req.query.hari !== undefined ? ' open' : '';
    const history = `<details id="riwayat" class="history"${historyOpen}><summary>Riwayat harga: ${rows.length} pengamatan terbaru · ${days} hari</summary><div class="history-content"><h2>Riwayat harga</h2>
      <form method="get" action="${esc(req.path)}#riwayat" class="market-filter">
      ${city ? `<input type="hidden" name="daerah" value="${esc(city)}">` : ''}
      <div class="market-field"><label for="harga-pasar">Pasar</label><select id="harga-pasar" name="pasar"><option value="">Semua pasar</option>${markets
        .map((m) => `<option value="${esc(m)}"${market === m ? ' selected' : ''}>${esc(m)}</option>`)
        .join('')}</select></div>
      <div class="market-field"><label for="harga-hari">Periode</label><select id="harga-hari" name="hari"><option value="7"${days === 7 ? ' selected' : ''}>7 hari</option>
      <option value="30"${days === 30 ? ' selected' : ''}>30 hari</option></select></div><button>Tampilkan</button></form>
      ${truncated ? '<p class="note">Ditampilkan maksimal 500 pengamatan terbaru. Pilih pasar atau periode lebih singkat untuk mempersempit histori.</p>' : ''}
      ${slug && chartMarket ? `<h3>Grafik · ${esc(chartMarket)}</h3>${makeChart(rows.filter((r) => r.region === chartMarket))}` : ''}
      ${
        rows.length
          ? `<div class="table-scroll" role="region" aria-label="Tabel riwayat harga" tabindex="0"><table><caption>${rows.length} pengamatan · ${days} hari terakhir</caption>
      <thead><tr><th scope="col">Tanggal</th><th scope="col">Komoditas</th><th scope="col">Harga</th><th scope="col">Pasar / tipe</th><th scope="col">Sumber</th></tr></thead><tbody>${tableRows}</tbody></table></div>`
          : '<p class="note">Tidak ada pengamatan pada periode ini. Coba periode atau pasar lain.</p>'
      }</div></details>`;
    const canonicalPath = req.params.slug === 'riwayat' ? '/harga' : req.path;
    res.send(
      layout(
        title,
        `<div class="price-browser">
      <p class="price-crumb"><a href="/">Beranda</a> / ${item ? '<a href="/harga">Harga</a> / ' + esc(label) : 'Harga'}</p>
      <h1>${esc(headingTitle)}</h1>
      <details class="price-filters"><summary>${esc(filterSummary)}</summary>
      <div class="price-options"><div role="group" aria-label="Daerah"><strong>Daerah</strong><div>${areaLinks}</div></div>
      <div role="group" aria-label="Komoditas"><strong>Komoditas</strong><div>${commodityLinks}</div></div></div></details>
      <section class="quote-section"><h2>Harga terakhir${city ? ' di ' + esc(city) : ' per daerah'}</h2>
      ${
        latest.length
          ? `<div class="quotes">${summaryCards(latest.slice(0, 6))}</div>${latest.length > 6 ? `<details class="more-prices"><summary>Tampilkan ${latest.length - 6} harga daerah lainnya</summary><div class="quotes more-prices-grid">${summaryCards(latest.slice(6))}</div></details>` : ''}`
          : `<div class="no-prices"><p>Belum ada harga terverifikasi untuk ${esc(label.toLowerCase())}${city ? ' di ' + esc(city) : ''}.</p>
      <a href="${esc(priceUrl('', city, days))}">Lihat komoditas lain</a> · <a href="/tentang-data">Periksa sumber</a></div>`
      }</section>
      ${latest.length ? history : ''}
      <div class="price-more"><a href="/tentang-data">Sumber & metode</a><a href="/harga/internasional">Data pasar internasional →</a></div></div>`,
        canonicalPath,
        {
          noindex: req.params.slug === 'riwayat' ? true : undefined,
          desc: city
            ? `Harga ${label.toLowerCase()} di ${city} menurut sumber resmi, disertai satuan, tipe harga, dan tanggal pencatatan.`
            : `${item ? 'Harga ' + label.toLowerCase() + ' terbaru' : 'Harga unggas terbaru'} dari sumber resmi per daerah, dengan satuan, tipe harga, dan tanggal pencatatan yang dapat diperiksa.`
        }
      )
    );
  });
};
