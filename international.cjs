module.exports = function ({ app, db, layout, heading, esc, articleRows }) {
  const categories = ['industri', 'kebijakan', 'kesehatan', 'pasar'];
  app.get(['/berita', '/berita/:category'], async (req, res, next) => {
    const category = req.params.category;
    const isScopePage = ['internasional', 'indonesia'].includes(category);
    if (category && !isScopePage && !categories.includes(category)) return next();
    const scope = isScopePage ? category : ['internasional', 'indonesia'].includes(req.query.sumber) ? req.query.sumber : '';
    const topic = isScopePage ? null : category || null;
    const q = String(req.query.q || '')
      .trim()
      .slice(0, 200);
    const page = Math.max(1, Math.min(1000, parseInt(req.query.halaman) || 1));
    const { rows } = await db.query(
      `SELECT id,title,slug,summary,source_name,published_at,category,source_scope,language,content_kind FROM articles WHERE visible=true
       AND ($1='' OR search @@ plainto_tsquery('simple',$1))
       AND ($2::text IS NULL OR category=$2)
       AND ($3='' OR source_scope=$3)
       ORDER BY published_at DESC, id DESC LIMIT 21 OFFSET $4`,
      [q, topic, scope, (page - 1) * 20]
    );
    function href(path, overrides = {}) {
      const params = new URLSearchParams({ ...(q ? { q } : {}), ...(scope ? { sumber: scope } : {}), ...overrides });
      return esc(path + (params.size ? '?' + params : ''));
    }
    const title =
      scope === 'internasional'
        ? 'Berita perunggasan internasional'
        : scope === 'indonesia'
          ? 'Berita dari sumber Indonesia'
          : 'Berita perunggasan';
    const sources = [
      ['', 'Semua sumber'],
      ['indonesia', 'Sumber Indonesia'],
      ['internasional', 'Sumber internasional']
    ];
    const canonicalParams = new URLSearchParams();
    if (q) canonicalParams.set('q', q);
    if (scope && !isScopePage) canonicalParams.set('sumber', scope);
    if (page > 1) canonicalParams.set('halaman', String(page));
    const canonical = page > 1 ? `https://unggas.net${req.path}?${canonicalParams}` : undefined;
    res.send(
      layout(
        title,
        `${heading('Kabar & konteks', title, 'Diurutkan menurut waktu terbit penerbit. Berita berbahasa Inggris ditampilkan dalam bahasa aslinya, dengan tautan ke sumber.')}
      <form class="search" action="${esc(req.path)}"><label for="q">Cari berita perunggasan</label><div><input id="q" name="q" value="${esc(q)}" maxlength="200" placeholder="Misalnya: ayam, poultry, atau bird flu"><button>Cari</button></div>${scope ? `<input type="hidden" name="sumber" value="${scope}">` : ''}</form>
      <p class="tabs-label">Topik berita</p><nav class="tabs news-tabs" aria-label="Pilih topik berita"><a href="${href('/berita')}" ${!topic ? 'aria-current="page"' : ''}>Semua topik</a>${categories.map((c) => `<a href="${href('/berita/' + c)}" ${topic === c ? 'aria-current="page"' : ''}>${c[0].toUpperCase() + c.slice(1)}</a>`).join('')}</nav><p class="tabs-label">Sumber</p><nav class="tabs news-tabs" aria-label="Pilih sumber berita">${sources.map(([value, label]) => `<a href="${href(topic ? '/berita/' + topic : '/berita', { sumber: value })}" ${scope === value ? 'aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
      <section aria-label="Daftar berita">${articleRows(rows.slice(0, 20))}</section>
      <div class="pagination">${page > 1 ? `<a href="${href(req.path, { halaman: String(page - 1) })}">← Sebelumnya</a>` : ''}<span>Halaman ${page}</span>${rows.length > 20 ? `<a href="${href(req.path, { halaman: String(page + 1) })}">Berikutnya →</a>` : ''}</div>`,
        req.path,
        {
          canonical,
          desc:
            scope === 'internasional'
              ? 'Kabar perunggasan dunia dari The Poultry Site, Zootecnica, dan Infovet, diringkas dengan tautan ke artikel asli.'
              : scope === 'indonesia'
                ? 'Berita perunggasan dari media Indonesia: harga, kebijakan, wabah, dan usaha peternakan rakyat.'
                : 'Kabar perunggasan Indonesia dan dunia: harga, wabah, kebijakan, dan usaha ternak, dengan tautan ke sumber aslinya.'
        }
      )
    );
  });
};
