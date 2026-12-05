require('dotenv').config();
const express = require('express'),
  { Pool } = require('pg'),
  Parser = require('rss-parser'),
  helmet = require('helmet'),
  crypto = require('crypto');
const app = express(),
  db = new Pool({ connectionString: process.env.DATABASE_URL, ...require('./database.cjs').poolOptions }),
  rss = new Parser({ timeout: 20000 });
if (typeof db.on === 'function') db.on('error', (error) => console.error('Idle database connection error:', error.code || error.name));
// Header yang sudah diatur nginx (snippets/security-headers.conf) dimatikan di sini supaya tidak terkirim
// ganda dengan nilai berbeda, misalnya X-Frame-Options SAMEORIGIN (helmet) vs DENY (nginx).
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginOpenerPolicy: false,
    crossOriginResourcePolicy: false,
    referrerPolicy: false,
    xXssProtection: false,
    xFrameOptions: false,
    xPermittedCrossDomainPolicy: false,
    xContentTypeOptions: false,
    strictTransportSecurity: false
  })
);
const { metrics, pruneSyncLogs } = require('./monitoring.cjs');
app.use(metrics.middleware);
app.use('/internal', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Robots-Tag', 'noindex, nofollow');
  next();
});
app.use(express.urlencoded({ extended: false, limit: '24kb' }));
app.use('/assets', express.static(__dirname + '/public', { maxAge: '1d' }));
// URL kanonik: satu bentuk per halaman. Trailing slash, huruf besar, dan /index.html
// diarahkan 301 ke bentuk kanonik agar Google tidak melihat dua halaman identik.
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const raw = req.path;
  if (raw.startsWith('//') || raw.includes('\\')) return res.sendStatus(400);
  if (raw.startsWith('/assets/') || raw.startsWith('/internal')) return next();
  // /harga/internasional/<ID>: ID seri dari sumber (FRED) peka huruf besar, jadi hanya
  // prefix yang dinormalkan; ID dibiarkan apa adanya.
  if (/^\/harga\/internasional\//i.test(raw)) {
    const id = raw.slice('/harga/internasional/'.length).replace(/\/+$/, '');
    const canon = '/harga/internasional/' + id;
    if (canon === raw) return next();
    const q0 = req.originalUrl.indexOf('?');
    return res.redirect(301, canon + (q0 > -1 ? req.originalUrl.slice(q0) : ''));
  }
  let target = raw;
  if (target === '/index.html') target = '/';
  if (target.length > 1 && target.endsWith('/')) target = target.replace(/\/+$/, '') || '/';
  if (target !== target.toLowerCase()) target = target.toLowerCase();
  if (target === raw) return next();
  const qs = req.originalUrl.indexOf('?');
  return res.redirect(301, target + (qs > -1 ? req.originalUrl.slice(qs) : ''));
});
// URL lama yang pernah terindeks tapi halamannya sudah tidak ada.
for (const [from, to] of [
  ['/privasi', '/kebijakan'],
  ['/ketentuan', '/kebijakan'],
  ['/diskusi', '/'],
  ['/masuk', '/']
])
  app.get(from, (req, res) => res.redirect(301, to));
// Jalur bawaan /favicon.ico untuk pembaca yang tidak membaca link ikon; berisi ikon ayam yang sama.
app.get('/favicon.ico', (req, res) => res.sendFile(__dirname + '/public/favicon-v8.ico', { maxAge: '1d' }));
const commodities = require('./commodities.cjs');
const { todayWib, validId, priceInput, externalUrl } = require('./validation.cjs');
const priceCache = require('./price-cache.cjs');
const sources = [
  ['The Poultry Site', 'rss internasional', 'https://www.thepoultrysite.com/news.rss', 'internasional'],
  ['Zootecnica International', 'rss internasional', 'https://zootecnicainternational.com/feed/', 'internasional'],
  ['Majalah Infovet', 'rss', 'https://www.majalahinfovet.com/feeds/posts/default?alt=rss'],
  ['Poultry Indonesia', 'rss', 'https://www.poultryindonesia.com/feed/'],
  ['CNN Indonesia', 'rss', 'https://www.cnnindonesia.com/rss'],
  ['CNN Indonesia Ekonomi', 'rss', 'https://www.cnnindonesia.com/ekonomi/rss'],
  ['SIMPONI Ternak', 'harga', 'https://simponiternak.pertanian.go.id/'],
  ['SPORA', 'harga', 'https://simpakan.ditjenpkh.pertanian.go.id/spora/backend/web/site/data-harga'],
  ['Bapanas', 'acuan', 'https://panelharga.badanpangan.go.id/']
];
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clean = (x) =>
  String(x || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const date = (x) =>
  x
    ? new Date(x).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })
    : 'Belum tersedia';
const money = (x) => new Intl.NumberFormat('id-ID').format(Number(x));
const slug = (x) =>
  clean(x)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const nav = [
  ['/', 'Beranda'],
  ['/harga', 'Harga'],
  ['/berita', 'Berita'],
  ['/panduan', 'Panduan'],
  ['/cari', 'Cari']
];
// Data terstruktur (JSON-LD) untuk setiap halaman yang dirender lewat layout().
// Deskripsi unik per halaman: ambil teks utama dari body, buang tag, potong ~155 karakter.
function describe(body) {
  const text = String(body || '')
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= 155) return text || 'Harga, berita, dan panduan perunggasan Indonesia.';
  const cut = text.slice(0, 155);
  const space = cut.lastIndexOf(' ');
  return (space > 90 ? cut.slice(0, space) : cut).replace(/[.,;:\s]+$/, '') + '…';
}
const SITE = 'https://unggas.net';
const OG_IMAGE = SITE + '/assets/og-image.jpg';
function pageType(path) {
  if (path.startsWith('/berita/artikel/')) return 'article';
  if (path.split('/').length === 4 && path.startsWith('/panduan/')) return 'article';
  return 'website';
}
function jsonLd(title, path, body, desc, image) {
  const type = pageType(path) === 'article' ? (/^\/berita\/artikel\//.test(path) ? 'NewsArticle' : 'Article') : 'WebPage';
  const org = {
    '@type': 'Organization',
    name: 'unggas.net',
    url: SITE,
    logo: { '@type': 'ImageObject', url: SITE + '/assets/favicon-v8-512.png' }
  };
  const isArticle = pageType(path) === 'article';
  const data = isArticle
    ? {
        '@context': 'https://schema.org',
        '@type': type,
        headline: title,
        description: desc,
        url: SITE + path,
        mainEntityOfPage: { '@type': 'WebPage', '@id': SITE + path },
        image: [image || OG_IMAGE],
        inLanguage: body.includes('<h1 lang="en">') ? 'en' : 'id',
        publisher: org
      }
    : {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: title,
        description: desc,
        url: SITE + path,
        inLanguage: 'id',
        isPartOf: { '@type': 'WebSite', name: 'unggas.net', url: SITE },
        publisher: org
      };
  const graph = [data, org, { '@type': 'WebSite', url: SITE, name: 'unggas.net', inLanguage: 'id', publisher: org }];
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`;
}
function layout(title, body, path = '/', opts = {}) {
  const desc = opts.desc || describe(body);
  const image = opts.image || OG_IMAGE;
  const type = opts.type || pageType(path);
  const canonical = esc(SITE + path);
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · unggas.net</title><meta name="description" content="${esc(desc)}"><meta property="og:site_name" content="unggas.net"><meta property="og:locale" content="id_ID"><meta property="og:type" content="${type}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${canonical}"><meta property="og:image" content="${image}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:type" content="image/jpeg"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${image}">${opts.noindex ? '<meta name="robots" content="noindex,follow">' : '<meta name="robots" content="index,follow,max-image-preview:large">'}${process.env.GOOGLE_SITE_VERIFICATION ? `<meta name="google-site-verification" content="${esc(process.env.GOOGLE_SITE_VERIFICATION)}">` : ''}<link rel="icon" type="image/png" sizes="16x16" media="(prefers-color-scheme: light)" href="/assets/favicon-v8-16.png"><link rel="icon" type="image/png" sizes="32x32" media="(prefers-color-scheme: light)" href="/assets/favicon-v8-32.png"><link rel="icon" type="image/png" sizes="192x192" media="(prefers-color-scheme: light)" href="/assets/favicon-v8-192.png"><link rel="icon" type="image/png" sizes="32x32" media="(prefers-color-scheme: dark)" href="/assets/favicon-v8-dark-32.png"><link rel="icon" type="image/png" sizes="192x192" media="(prefers-color-scheme: dark)" href="/assets/favicon-v8-dark-192.png"><link rel="icon" href="/assets/favicon-v8.ico" sizes="any"><link rel="apple-touch-icon" sizes="180x180" href="/assets/apple-touch-icon-v8.png"><link rel="canonical" href="${canonical}"><link rel="alternate" type="application/rss+xml" href="/rss.xml" title="Berita unggas.net"><link rel="preload" href="/assets/font-0.woff2?v=2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/assets/font-4.woff2?v=2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/assets/style.css?v=20261204-1"><link rel="stylesheet" href="/assets/content-v10.css?v=20261204-3"><link rel="stylesheet" href="/assets/navigation-v1.css?v=20261204-1">${jsonLd(title, path, body, desc, image)}${opts.extraLd || ''}</head><body><a class="skip" href="#utama">Langsung ke konten</a><div class="topline"><span>Portal perunggasan Indonesia</span><span>${date(new Date())} · WIB</span></div><header><a class="brand" href="/">unggas<span>.net</span></a><nav aria-label="Navigasi utama">${nav.map(([url, t]) => `<a ${path === url ? 'aria-current="page"' : url !== '/' && path.startsWith(url + '/') ? 'aria-current="location"' : ''} href="${url}">${t}</a>`).join('')}</nav><form class="header-search" action="/cari" role="search"><input name="q" type="search" aria-label="Cari di unggas.net: harga, berita, panduan" placeholder="Cari harga, berita, panduan…" maxlength="200"><button>Cari</button></form><a class="data-link" href="/tentang-data">Sumber & metode ↗</a></header><main id="utama">${body}</main><footer><a class="brand" href="/">unggas.net</a><p>Informasi untuk keputusan di kandang.</p><div><a href="/apa-itu-unggas">Apa itu unggas</a><a href="/tentang-data">Sumber & metode</a><a href="/tentang">Tentang</a><a href="/kebijakan">Kebijakan konten</a><a href="/rss.xml">RSS</a></div><small>© ${new Date().getFullYear()} unggas.net · Tanggal data mengikuti publikasi sumber.</small></footer></body></html>`;
}
function heading(k, t, desc = '') {
  return `<div class="intro"><p class="eyebrow">${k}</p><h1>${t}</h1>${desc ? `<p class="lead">${desc}</p>` : ''}</div>`;
}
async function priceCards() {
  const { rows } = await priceCache.cards(db);
  return `<div class="prices">${[...commodities]
    .sort((a, b) => Number(rows.some((r) => r.commodity === b[0])) - Number(rows.some((r) => r.commodity === a[0])))
    .map(([s, n, u, src]) => {
      const r = rows.find((x) => x.commodity === s);
      return `<a class="price-card${r ? '' : ' empty'}" href="/harga/${s}"><span>${n} <span aria-hidden="true">↗</span></span><strong>${r ? 'Rp ' + money(r.price) : '—'}</strong><small>${r ? esc(r.region) + ' · per ' + esc(r.unit) + ' · ' + esc(r.price_type) : 'Belum ada data dari sumber resmi'}</small><div>${r ? date(r.observed_at) : esc(src)} <span>${r ? 'Lihat histori' : 'Lihat sumber'}</span></div></a>`;
    })
    .join('')}</div>`;
}
function articleRows(rows) {
  return rows.length
    ? rows
        .map(
          (a, i) =>
            `<article class="news-row"><span class="news-no">${String(i + 1).padStart(2, '0')}</span><div><p class="eyebrow">${esc(a.category)}${a.content_kind === 'analisis_data' ? ' · Analisis data' : ''} <span>· ${a.source_scope === 'internasional' ? 'Sumber internasional · ' + (a.language === 'en' ? 'Bahasa Inggris' : 'Bahasa Indonesia') : 'Sumber Indonesia'} </span><span>· ${esc(a.source_name)}</span></p><h3 lang="${esc(a.language || 'id')}"><a href="/berita/artikel/${a.id}/${esc(a.slug)}">${esc(a.title)}</a></h3><p lang="${esc(a.language || 'id')}">${esc(a.summary)}</p><small>${date(a.published_at)}</small></div><a class="open" href="/berita/artikel/${a.id}/${esc(a.slug)}" aria-label="Baca ${esc(a.title)}">↗</a></article>`
        )
        .join('')
    : '<div class="empty"><h3>Belum ada berita yang sesuai</h3><p>Artikel akan ditampilkan setelah sumber berhasil disinkronkan dan lolos filter unggas.</p></div>';
}
const guideCats = ['broiler', 'layer', 'kesehatan', 'pakan', 'kandang', 'manajemen', 'pemula'];
require('./market-data.cjs').register({ app, db, layout, heading, esc, date });
require('./prices-page.cjs')({ app, db, commodities, layout, heading, esc, date, money, priceCards, makeChart });
require('./fred-news.cjs').register({ app, db, layout, heading, esc, date, articleRows });
require('./international.cjs')({ app, db, layout, heading, esc, articleRows });
const content = require('./content.cjs')({ app, db, layout, heading, esc, date, articleRows, guideCats });
require('./pillar.cjs')({ app, db, layout, heading, esc, date, commodities });
function guideLinks() {
  return content.list(content.guides);
}
async function homeRegions() {
  const { rows: areas } = await priceCache.areas(db);
  const rows = [...new Set(areas.map((r) => r.city))].map((city) => ({ city }));
  if (!rows.length) return '';
  return `<div class="home-regions"><strong>Harga menurut daerah</strong>${rows
    .map(({ city }) => `<a href="/harga?daerah=${encodeURIComponent(city)}">${esc(city)}</a>`)
    .join('')}</div>`;
}
app.get('/', async (req, res) => {
  const { rows } = await db.query(
    'SELECT id,title,slug,summary,source_name,published_at,category,source_scope,language,content_kind FROM articles WHERE visible=true ORDER BY published_at DESC,id DESC LIMIT 5'
  );
  res.send(
    layout(
      'Harga dan kabar perunggasan Indonesia',
      `${heading('Harga · Berita · Panduan', 'Harga unggas dari pasar.<br>Untuk peternak.', 'Pantau harga ayam, telur, DOC, dan pakan. Ikuti kabar yang memengaruhi usaha ternak Anda.')}<section class="section"><div class="section-head"><h2>Harga unggas</h2><a href="/harga">Lihat semua harga →</a></div>${await homeRegions()}${await priceCards()}<p class="note">Saat ini harga terverifikasi berasal dari pasar Pekanbaru dan Kebumen; wilayah lain menyusul begitu sumber resminya tersedia. Harga mengikuti tanggal, wilayah, dan tipe harga dari sumber. <a href="/tentang-data">Baca metode data</a>.</p></section><div class="editorial-grid"><section class="section"><div class="section-head"><h2>Kabar perunggasan</h2><a href="/berita">Semua berita ↗</a></div>${articleRows(rows)}</section><aside><p class="eyebrow">Catatan data</p><h2>Harga yang jelas asalnya.</h2><p>Setiap angka disertai sumber, wilayah, satuan, dan tanggal pencatatan.</p><p>Saat sumber belum tersedia, harga ditampilkan sebagai tidak tersedia.</p><a href="/tentang-data">Kenali sumber data ↗</a><div class="aside-rule"></div><p class="eyebrow">Panduan praktis</p><h3>Mulai dari kandang.</h3><p>Temukan topik broiler, layer, pakan, kesehatan, dan manajemen.</p><a href="/panduan">Buka pusat panduan ↗</a><div class="aside-rule"></div><p class="eyebrow">Dasar</p><h3>Baru mulai beternak?</h3><p>Kenali dulu apa itu unggas, jenis yang umum diternakkan, dan urutan langkah memulainya.</p><a href="/apa-itu-unggas">Apa itu unggas ↗</a></aside></div><section class="section"><div class="section-head"><h2>Pengetahuan di kandang</h2><a href="/panduan">Semua panduan ↗</a></div>${guideLinks()}</section>`,
      '/',
      {
        desc: 'Harga unggas hari ini: telur ayam ras, daging ayam, DOC, dan pakan dari sumber resmi, lengkap dengan wilayah, satuan, dan tanggal. Plus berita dan panduan beternak.'
      }
    )
  );
});
function makeChart(rows) {
  return require('./price-chart.cjs')(rows, esc, date, money);
}
app.get('/berita/artikel/:id/:slug', async (req, res) => {
  if (!validId(req.params.id)) return notFound(req, res);
  const a = req.loadedArticle;
  if (!a) return notFound(req, res);
  if (req.params.slug !== a.slug) return res.redirect(301, '/berita/artikel/' + a.id + '/' + a.slug);
  const related = await db.query(
    'SELECT id,title,slug,summary,source_name,published_at,category,source_scope,language,content_kind FROM articles WHERE id<>$1 AND category=$2 AND visible=true ORDER BY published_at DESC,id DESC LIMIT 3',
    [a.id, a.category]
  );
  res.send(
    layout(
      a.title,
      `<a class="breadcrumb" href="/berita">Berita / ${esc(a.category)}</a><article class="article">${heading(esc(a.category), esc(a.title)).replace('<h1>', '<h1 lang="' + esc(a.language || 'id') + '">')}<p class="byline">${esc(a.source_name)} · ${a.source_scope === 'internasional' ? 'Sumber internasional · Bahasa Inggris · ' : ''}${date(a.published_at)}</p><p class="lead" lang="${esc(a.language || 'id')}">${esc(a.summary || 'Sumber tidak menyertakan ringkasan. Baca berita selengkapnya di situs penerbit.')}</p><a class="button" href="${esc(a.article_url)}" rel="noopener noreferrer">Baca di ${esc(a.source_name)} ↗</a><p class="note">Ringkasan berasal dari metadata penerbit. Hak cipta artikel tetap milik sumber.</p></article><section class="section"><h2>Berita terkait</h2>${articleRows(related.rows)}</section>`,
      req.path,
      {
        desc: (clean(a.summary || '').slice(0, 152) || a.title).replace(/[.,;:\s]+$/, '') + ' · ' + a.source_name,
        noindex: a.language === 'en' && a.content_kind !== 'analisis_data',
        type: 'article',
        image: require('fs').existsSync(__dirname + '/public/og/' + a.id + '.jpg')
          ? 'https://unggas.net/assets/og/' + a.id + '.jpg'
          : undefined
      }
    )
  );
});
app.get('/tentang-data', async (req, res) => {
  const { rows } = await db.query('SELECT * FROM sources ORDER BY id');
  res.send(
    layout(
      'Sumber & metode',
      `${heading('Transparansi data', 'Sumber & metode', 'Lihat dari mana informasi berasal dan kapan pembaruan terakhir berhasil.')}<div class="source-list">${rows.map((s) => `<article><div><p class="eyebrow">${esc(s.type)}</p><h2><a href="${esc(s.url)}" rel="noopener">${esc(s.name)} ↗</a></h2></div><div><p>${s.last_success ? 'Sinkronisasi berhasil' : 'Belum terhubung ke data terstruktur'}</p><small>${s.last_success ? date(s.last_success) : 'Menunggu akses sumber terverifikasi'}</small></div></article>`).join('')}</div><article class="article"><h2>Cara membaca harga</h2><p>Harga SIMBOK adalah harga konsumen di pasar Kebumen. TPID Pekanbaru menyediakan harga telur dan daging ayam ras per pasar serta seri rata-rata kota. Harga daging ayam dibedakan dari ayam broiler hidup. Keduanya bukan harga nasional. Nilai dicatat dalam rupiah dengan wilayah, satuan, tipe harga, tanggal pengamatan, dan waktu pengambilan. Harga produsen, konsumen, dan harga acuan disimpan terpisah. Data antarwilayah tidak dianggap sebagai satu seri.</p><h2>Saat sumber tidak tersedia</h2><p>Kami tidak membuat angka pengganti. Data terakhir tetap mempertahankan tanggal aslinya. Data yang berusia lebih dari dua hari perlu diperiksa kembali ke sumber. Input manual harus menyertakan tautan dan tanggal sumber.</p><h2>Berita dan duplikasi</h2><p>Kami menyimpan judul, ringkasan metadata, sumber, dan tautan asli. Artikel penuh dan gambar penerbit tidak disalin. URL dibersihkan dari parameter pelacakan; judul identik atau sangat mirip dalam 72 jam digabung.</p><h2>Analisis berbasis data FRED</h2><p>Tulisan analisis oleh unggas.net menggunakan data IMF atau BLS melalui FRED. Periode observasi bulanan, satuan asli, sumber, dan tanggal pengambilan disertakan pada setiap artikel. Persentase dihitung dari observasi berurutan. Nilai internasional tersebut tidak dimasukkan sebagai harga harian Indonesia. Halaman data internasional menyimpan sampai 36 observasi terakhir untuk setiap seri; waktu pengambilan dan pembaruan sumber ditampilkan di halaman tersebut. Penerbitan analisis berbeda dari sinkronisasi feed berita.</p><h2>Jadwal pembaruan</h2><p>Feed berita diperiksa setiap 15 menit. Histori SIMBOK Kebumen dan TPID Pekanbaru diperiksa setiap jam. Sumber SIMPONI dan SPORA masih menunggu akses data yang dapat diverifikasi. Waktu pembaruan mengikuti ketersediaan penerbit.</p></article>`,
      req.path
    )
  );
});
app.get('/tentang', (req, res) =>
  res.send(
    layout(
      'Tentang',
      heading(
        'unggas.net',
        'Informasi untuk peternak Indonesia',
        'Portal berita, panduan, dan data harga perunggasan untuk peternak broiler, layer, dan pemula.'
      ) +
        '<article class="article"><p>Periksa konteks, wilayah, dan tanggal data sebelum mengambil keputusan usaha. Untuk kesehatan ternak, konsultasikan kondisi kandang dengan dokter hewan atau petugas setempat.</p></article>',
      req.path
    )
  )
);
app.get('/kebijakan', (req, res) =>
  res.send(
    layout(
      'Kebijakan konten',
      heading('Kebijakan konten', 'Sumber tetap terlihat.') +
        '<article class="article"><p>Hak cipta berita tetap milik penerbit. unggas.net menampilkan metadata teks dan tautan ke artikel asli. Pengambilan data mengikuti akses yang disediakan sumber. Konten dapat dikoreksi atau disembunyikan melalui panel internal.</p><p>Situs tidak menyediakan akun publik, komentar, transaksi, atau pelacak iklan. Server dapat mencatat permintaan teknis untuk pengoperasian dan keamanan layanan.</p></article>',
      req.path
    )
  )
);
function auth(req, res, next) {
  const raw = Buffer.from((req.headers.authorization || '').replace(/^Basic /, ''), 'base64').toString();
  const expected = 'admin:' + process.env.ADMIN_PASSWORD;
  const a = crypto.createHash('sha256').update(raw).digest(),
    b = crypto.createHash('sha256').update(expected).digest();
  if (!process.env.ADMIN_PASSWORD || !crypto.timingSafeEqual(a, b)) {
    res.set('WWW-Authenticate', 'Basic realm="unggas internal"');
    return res.status(401).send('Autentikasi diperlukan');
  }
  next();
}
// Token CSRF dihitung dari rahasia acak per proses (bukan dari password admin) sehingga berubah setiap restart.
const csrfSecret = crypto.randomBytes(32);
function csrf() {
  return crypto.createHmac('sha256', csrfSecret).update('unggas-internal').digest('hex');
}
app.use('/internal', auth);
app.use('/internal', (req, res, next) => {
  if (req.method === 'POST' && req.body?.csrf !== csrf()) return res.status(403).send('Form tidak valid');
  next();
});
app.get('/internal', async (req, res) => {
  const [a, s, l, p] = await Promise.all(
    [
      'SELECT * FROM articles ORDER BY id DESC LIMIT 40',
      'SELECT * FROM sources ORDER BY id',
      'SELECT * FROM sync_logs ORDER BY id DESC LIMIT 20',
      'SELECT * FROM prices ORDER BY id DESC LIMIT 20'
    ].map((q) => db.query(q))
  );
  res.send(
    layout(
      'Panel internal',
      heading('Internal', 'Observasi & koreksi') +
        `<p>Pengguna: admin · <a href="/tentang-data">Status sumber</a></p><h2>Input harga bersumber</h2><form method="post" action="/internal/price" class="admin-form"><input type="hidden" name="csrf" value="${csrf()}"><label>Komoditas<select name="commodity">${commodities.map((c) => `<option value="${c[0]}">${c[1]}</option>`).join('')}</select></label><label>Harga rupiah<input name="price" type="number" step="0.01" min="0.01" max="1000000000" required></label><label>Satuan<select name="unit"><option>kg</option><option>ekor</option></select></label><label>Wilayah<input name="region" required maxlength="100"></label><label>Tipe harga<select name="price_type"><option>produsen</option><option>konsumen</option><option>acuan</option></select></label><label>Nama sumber<input name="source_name" required maxlength="120"></label><label>URL bukti sumber<input name="source_url" type="url" required></label><label>Tanggal data<input name="observed_at" type="date" max="${todayWib()}" required></label><button>Simpan pengamatan</button></form><h2>Pengamatan terbaru</h2>${p.rows.map((r) => `<p>${esc(r.commodity)} · Rp ${money(r.price)} · ${esc(r.region)} · ${date(r.observed_at)}</p>`).join('') || '<p>Belum ada pengamatan.</p>'}<h2>Artikel</h2>${a.rows.map((r) => `<form class="admin-row" method="post" action="/internal/article"><input type="hidden" name="csrf" value="${csrf()}"><input type="hidden" name="id" value="${r.id}"><span>${esc(r.title)} · ${r.visible ? 'Publik' : 'Tersembunyi'}</span><button name="visible" value="${!r.visible}">${r.visible ? 'Sembunyikan' : 'Tampilkan'}</button></form>`).join('')}<h2>Sinkronisasi</h2>${l.rows.map((r) => `<p>${date(r.created_at)} · ${esc(r.source_name)} · ${esc(r.status)} · ${r.count} data · ${esc(r.error || '')}</p>`).join('')}`,
      req.path
    )
  );
});
app.post('/internal/price', async (req, res) => {
  const values = priceInput(req.body);
  if (!values) return res.status(400).send('Periksa semua field harga dan tanggal sumber.');
  await db.query(
    `INSERT INTO prices(commodity,price,unit,region,price_type,source_name,source_url,observed_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT(commodity,region,price_type,source_name,observed_at)
    DO UPDATE SET price=excluded.price,unit=excluded.unit,source_url=excluded.source_url,collected_at=now()
    WHERE (prices.price,prices.unit,prices.source_url) IS DISTINCT FROM (excluded.price,excluded.unit,excluded.source_url)`,
    values
  );
  priceCache.invalidate();
  res.redirect(303, '/internal');
});
app.post('/internal/article', async (req, res) => {
  if (!validId(req.body?.id) || !['true', 'false'].includes(req.body.visible)) return res.sendStatus(400);
  await db.query('UPDATE articles SET visible=$1 WHERE id=$2', [req.body.visible === 'true', req.body.id]);
  res.redirect(303, '/internal');
});
app.get('/robots.txt', (req, res) => {
  res.set('Cache-Control', 'public, max-age=600, must-revalidate');
  res.set('CDN-Cache-Control', 'max-age=600');
  res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /internal\nDisallow: /cari\n\nSitemap: https://unggas.net/sitemap.xml');
});
app.get('/rss.xml', async (req, res) => {
  const { rows } = await db.query('SELECT * FROM articles WHERE visible=true ORDER BY published_at DESC LIMIT 30');
  res
    .type('xml')
    .send(
      `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>unggas.net</title><link>https://unggas.net</link><description>Berita perunggasan Indonesia</description>${rows.map((a) => `<item><title>${esc(a.title)}</title><link>https://unggas.net/berita/artikel/${a.id}/${esc(a.slug)}</link><guid>unggas-${a.id}</guid><description>${esc(a.summary)}</description><pubDate>${new Date(a.published_at).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`
    );
});
app.get('/health', async (req, res) => {
  await db.query('SELECT 1');
  res.json({ status: 'ok' });
});
function notFound(req, res) {
  res
    .status(404)
    .send(
      layout(
        'Halaman tidak ditemukan',
        heading('404', 'Halaman tidak ditemukan') + '<a class="button" href="/">Kembali ke beranda</a>',
        req.path
      )
    );
}
app.use(notFound);
app.use((err, req, res, next) => {
  console.error(err.stack || err);
  res
    .status(500)
    .send(
      layout('Layanan sementara terganggu', heading('Gangguan layanan', 'Data belum dapat dimuat', 'Silakan coba lagi beberapa saat.'))
    );
});
let syncing = false;
async function sync() {
  if (syncing) return;
  syncing = true;
  try {
    for (const [name, type, url, scope = 'indonesia'] of sources.filter((s) => s[1].startsWith('rss'))) {
      let count = 0;
      const started = Date.now();
      try {
        const feed = await rss.parseString(await require('./safe-fetch.cjs').fetchText(url, { maxBytes: 1024 * 1024, timeoutMs: 20000 }));
        await require('./database.cjs').transaction(db, async (client) => {
          for (const item of feed.items.slice(0, 100)) {
            const title = clean(item.title);
            if (!title || title.length > 500) continue;
            if (!require('./relevance.cjs').relevant(title, clean(item.contentSnippet || item.summary))) continue;
            let link;
            try {
              const validated = externalUrl(item.link);
              if (!validated) continue;
              link = new URL(validated);
              link.hash = '';
              for (const k of [...link.searchParams.keys()]) if (/^utm_|fbclid|gclid/.test(k)) link.searchParams.delete(k);
            } catch {
              continue;
            }
            const published = new Date(item.isoDate || item.pubDate);
            if (isNaN(published) || published > new Date()) continue;
            const normalized = slug(title);
            if (!normalized) continue;
            const near = await client.query(
              "SELECT normalized_title FROM articles WHERE published_at BETWEEN $1::timestamptz-interval '72 hours' AND $1::timestamptz+interval '72 hours'",
              [published]
            );
            const words = new Set(normalized.split('-'));
            if (
              near.rows.some((r) => {
                const w = new Set(r.normalized_title.split('-'));
                const n = [...words].filter((x) => w.has(x)).length;
                return n / (words.size + w.size - n) > 0.88;
              })
            )
              continue;
            const category = /harga|pasar|pasokan|market|price|export|import|supply|production/i.test(title)
              ? 'pasar'
              : /penyakit|vaksin|flu burung|disease|vaccine|bird flu|avian|biosecurity/i.test(title)
                ? 'kesehatan'
                : /kebijakan|menteri|aturan|pemerintah|policy|regulation|government/i.test(title)
                  ? 'kebijakan'
                  : 'industri';
            const result = await client.query(
              'INSERT INTO articles(title,slug,normalized_title,summary,source_name,article_url,published_at,category,source_scope,language) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING',
              [
                title,
                normalized,
                normalized,
                require('./relevance.cjs').teaser(item.contentSnippet || item.summary),
                name,
                link.href,
                published,
                category,
                scope,
                scope === 'internasional' ? 'en' : 'id'
              ]
            );
            count += result.rowCount;
          }
          await client.query('UPDATE sources SET last_success=now() WHERE name=$1', [name]);
          await client.query('INSERT INTO sync_logs(source_name,status,count) VALUES($1,$2,$3)', [name, 'berhasil', count]);
        });
        metrics.ingestion(name, 'berhasil', count, Date.now() - started);
      } catch (e) {
        metrics.ingestion(name, 'gagal', 0, Date.now() - started);
        await db.query('INSERT INTO sync_logs(source_name,status,count,error) VALUES($1,$2,$3,$4)', [
          name,
          'gagal',
          0,
          e.message.slice(0, 250)
        ]);
      }
    }
  } finally {
    syncing = false;
  }
}
async function start() {
  await require('./schema.cjs').ensureAll(db);
  for (const [name, type, url] of sources)
    await db.query('INSERT INTO sources(name,type,url) VALUES($1,$2,$3) ON CONFLICT(name) DO NOTHING', [name, type, url]);
  const server = app.listen(3020, '127.0.0.1', () => console.log('unggas portal listening on 127.0.0.1:3020'));
  // systemd mengirim SIGTERM saat stop: selesaikan permintaan yang sedang berjalan, tutup pool, lalu keluar.
  for (const signal of ['SIGTERM', 'SIGINT'])
    process.on(signal, () => {
      server.close(() =>
        db.end().then(
          () => process.exit(0),
          () => process.exit(0)
        )
      );
      setTimeout(() => process.exit(1), 10000).unref();
    });
  const runSync = () => sync().catch((error) => console.error('RSS sync failed:', error.code || error.name));
  runSync();
  setInterval(() => metrics.flush(), 60 * 1000).unref();
  const prune = () => pruneSyncLogs(db).catch((error) => console.error('Sync-log retention failed:', error.code || error.name));
  prune();
  setInterval(prune, 24 * 60 * 60 * 1000).unref();
  setInterval(runSync, 15 * 60 * 1000).unref();
}
// Importing the app for integration tests must not start ingestion or bind a fixed port.
if (typeof module !== 'undefined') module.exports = { app, db };
if (typeof module === 'undefined' || require.main === module) {
  start()
    .then(() => require('./price-adapter.cjs').start(db))
    .then(() => require('./regional-adapter.cjs').start(db))
    .catch((e) => {
      console.error(e.message);
      process.exit(1);
    });
}
