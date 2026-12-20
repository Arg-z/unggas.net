const guides = require('./guides.json');
const parseGuideDate = (value) => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};
module.exports = function ({ app, db, layout, heading, esc, date, articleRows, guideCats }) {
  const url = (g) => `/panduan/${g.category}/${g.slug}`;
  const list = (items) =>
    `<div class="guide-articles">${items.map((g) => `<article class="news-row"><div><p class="eyebrow">Panduan ${esc(g.category)}</p><h3><a href="${url(g)}">${esc(g.title)}</a></h3><p>${esc(g.summary)}</p><small>unggas.net · Rujukan di dalam artikel</small></div><a class="open" href="${url(g)}" aria-label="Baca ${esc(g.title)}">↗</a></article>`).join('')}</div>`;
  app.get('/panduan/:cat/:slug', (req, res) => {
    const g = guides.find((x) => x.category === req.params.cat && x.slug === req.params.slug);
    if (!g)
      return res
        .status(404)
        .send(layout('Panduan tidak ditemukan', heading('404', 'Panduan tidak ditemukan'), req.path, { noindex: true, type: 'website' }));
    const related = guides.filter((x) => x !== g).slice(0, 3);
    const publishedAt = parseGuideDate(g.publishedAt);
    const updatedAt = parseGuideDate(g.updatedAt);
    const dateLabel = updatedAt ? `Diperbarui ${date(updatedAt)}` : publishedAt ? `Terbit ${date(publishedAt)}` : '';
    res.send(
      layout(
        g.title,
        `<a class="breadcrumb" href="/panduan/${g.category}">Panduan / ${esc(g.category)}</a><article class="article">${heading('Panduan ' + esc(g.category), esc(g.title), esc(g.summary))}<p class="byline">Disusun unggas.net${dateLabel ? ' · ' + dateLabel : ''} · ${Math.max(
          1,
          Math.ceil(
            g.sections
              .map((s) => s.text)
              .join(' ')
              .split(/\s+/).length / 180
          )
        )} menit baca</p><nav class="guide-toc" aria-label="Isi panduan"><strong>Isi panduan</strong>${g.sections.map((s, i) => `<a href="#bagian-${i + 1}">${esc(s.title)}</a>`).join('')}</nav>${g.sections.map((s, i) => `<section id="bagian-${i + 1}"><h2>${esc(s.title)}</h2><p>${esc(s.text)}</p></section>`).join('')}<section class="guide-sources"><h2>Rujukan</h2><p>Materi ini merupakan penjelasan ringkas dari rujukan berikut dan catatan praktis unggas.net. Sesuaikan penerapan dengan jenis ayam serta kondisi kandang.</p><ul>${g.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)} ↗</a></li>`).join('')}</ul><p class="note">Untuk penentuan program kesehatan, vaksinasi, atau penanganan ayam sakit, gunakan pendampingan dokter hewan.</p></section></article><section class="section"><h2>Panduan lain</h2>${list(related)}</section>`,
        req.path,
        {
          desc: g.summary,
          article: {
            author: { '@type': 'Organization', name: 'unggas.net', url: 'https://unggas.net/' },
            ...(publishedAt ? { datePublished: publishedAt.toISOString() } : {}),
            ...(updatedAt ? { dateModified: updatedAt.toISOString() } : {})
          }
        }
      )
    );
  });
  app.get(['/panduan', '/panduan/:cat'], (req, res) => {
    const cat = req.params.cat;
    if (cat && !guideCats.includes(cat))
      return res
        .status(404)
        .send(layout('Kategori tidak ditemukan', heading('404', 'Kategori tidak ditemukan'), req.path, { noindex: true, type: 'website' }));
    const selected = guides.filter((g) => !cat || g.category === cat);
    res.send(
      layout(
        cat ? 'Panduan ' + cat : 'Pusat panduan',
        `${heading('Pengetahuan di kandang', cat ? 'Panduan ' + esc(cat) : 'Pusat panduan', 'Langkah praktis untuk pemeliharaan unggas, dengan rujukan yang dapat Anda periksa.')}<div class="tabs"><a href="/panduan" ${!cat ? 'aria-current="page"' : ''}>Semua panduan</a>${guideCats.map((c) => `<a href="/panduan/${c}" ${cat === c ? 'aria-current="page"' : ''}>${c[0].toUpperCase() + c.slice(1)}</a>`).join('')}</div><p class="note">${selected.length} panduan tersedia · Artikel disusun oleh unggas.net.</p>${list(selected)}`,
        req.path,
        {
          desc: cat
            ? `Panduan ${cat} untuk peternak unggas: langkah praktis di kandang, disusun unggas.net dengan rujukan yang dapat diperiksa.`
            : 'Panduan beternak unggas: broiler, layer, pakan, kesehatan, kandang, dan manajemen. Langkah praktis dengan rujukan yang dapat diperiksa.'
        }
      )
    );
  });
  app.get('/cari', async (req, res) => {
    const q = String(req.query.q || '')
      .slice(0, 200)
      .trim();
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const found = q
      ? guides.filter((g) =>
          terms.every((t) =>
            (g.title + ' ' + g.summary + ' ' + g.category + ' ' + g.sections.map((s) => s.text).join(' ')).toLowerCase().includes(t)
          )
        )
      : [];
    const page = Math.max(1, Math.min(1000, parseInt(req.query.halaman) || 1));
    const { rows } = await db.query(
      "SELECT id,title,slug,summary,source_name,published_at,category,source_scope,language,content_kind FROM articles WHERE visible=true AND ($1='' OR search @@ plainto_tsquery('simple',$1)) ORDER BY published_at DESC,id DESC LIMIT 21 OFFSET $2",
      [q, (page - 1) * 20]
    );
    const commodities = require('./commodities.cjs')
      .map((c) => [c[0], c[1]])
      .filter((c) => terms.length && terms.every((t) => (c[0] + ' ' + c[1]).toLowerCase().includes(t)));
    res.send(
      layout(
        'Pencarian',
        `${heading('Berita · Panduan · Harga', 'Cari informasi unggas')}<form class="search" action="/cari"><label for="q">Cari berita, panduan, atau komoditas</label><div><input id="q" name="q" maxlength="200" value="${esc(q)}" placeholder="Misalnya: pakan atau biosekuriti"><button>Cari</button></div></form>${q ? `<p>Hasil untuk “${esc(q)}”</p>` : ''}${commodities.length ? `<h2>Komoditas</h2><div class="tabs">${commodities.map((c) => `<a href="/harga/${c[0]}">${c[1]} ↗</a>`).join('')}</div>` : ''}${found.length ? `<section class="section"><h2>Panduan</h2>${list(found)}</section>` : ''}<section class="section"><h2>Berita</h2>${articleRows(rows.slice(0, 20))}</section><div class="pagination">${page > 1 ? `<a href="?q=${encodeURIComponent(q)}&halaman=${page - 1}">← Sebelumnya</a>` : ''}<span>Halaman ${page}</span>${rows.length > 20 ? `<a href="?q=${encodeURIComponent(q)}&halaman=${page + 1}">Berikutnya →</a>` : ''}</div>`,
        req.path,
        { noindex: true, desc: 'Cari berita, panduan, dan komoditas perunggasan di unggas.net.' }
      )
    );
  });
  app.get('/sitemap.xml', async (req, res) => {
    const { rows } = await db.query(
      "SELECT id,slug,published_at FROM articles WHERE visible=true AND language='id' AND content_kind <> 'ringkasan' ORDER BY id DESC LIMIT 5000"
    );
    const urls = [
      '/',
      '/harga',
      '/harga/ayam-broiler',
      '/harga/telur',
      '/harga/doc',
      '/harga/pakan',
      '/harga/daging-ayam-ras',
      '/harga/internasional',
      ...require('./market-data.cjs').definitions.map((s) => '/harga/internasional/' + s.id),
      '/berita',
      '/berita/internasional',
      '/berita/indonesia',
      '/panduan',
      '/apa-itu-unggas',
      '/tentang-data',
      '/tentang',
      '/kebijakan',
      ...guideCats.map((c) => '/panduan/' + c),
      ...guides.map(url)
    ];
    const entries = urls
      .map((u) => ({ u, lm: null }))
      .concat(
        rows.map((a) => ({
          u: '/berita/artikel/' + a.id + '/' + a.slug,
          lm: new Date(a.published_at).toISOString().slice(0, 10)
        }))
      );
    const body =
      '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      entries
        .map((e) => '<url><loc>https://unggas.net' + esc(e.u) + '</loc>' + (e.lm ? '<lastmod>' + e.lm + '</lastmod>' : '') + '</url>')
        .join('') +
      '</urlset>';
    res.set('Cache-Control', 'public, max-age=600, must-revalidate');
    res.type('application/xml').send(body);
  });
  return { list, guides };
};
