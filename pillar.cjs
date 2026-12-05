// Halaman pilar untuk kata kunci "unggas". Satu halaman yang menjawab definisi,
// jenis, dan cara memulai, lalu menautkan ke halaman harga, berita, dan panduan.
module.exports = function ({ app, db, layout, heading, esc, date, commodities }) {
  const SECTIONS = [
    {
      id: 'definisi',
      h: 'Apa yang dimaksud unggas',
      p: [
        'Unggas adalah kelompok burung yang dipelihara manusia untuk diambil hasilnya, baik daging, telur, maupun bulunya. Kamus Besar Bahasa Indonesia memberi batas yang sederhana: hewan bersayap dan berbulu, berkaki dua, dan berkembang biak dengan bertelur. Dalam praktik peternakan, batas itu dipersempit lagi menjadi burung yang sudah didomestikasi, bukan burung liar yang sesekali ditangkap.',
        'Kata unggas dipakai untuk hewan ternaknya, bukan untuk spesiesnya di alam. Ayam hutan merah masih disebut ayam hutan; keturunannya yang dipelihara di kandang disebut ayam peliharaan atau ayam ras. Pembedaan ini berguna karena tata cara pemeliharaan, pakan, dan risiko penyakitnya berbeda jauh antara burung liar dan ternak.'
      ]
    },
    {
      id: 'jenis',
      h: 'Jenis unggas yang diternakkan di Indonesia',
      p: [
        'Paling tidak ada lima kelompok yang umum ditemui di kandang peternak Indonesia, dan masing-masing punya arah usaha yang berbeda.'
      ],
      list: [
        [
          'Ayam broiler',
          'Ayam pedaging yang dipanen pada umur sekitar lima sampai enam minggu. Siklus pendek, modal kerja berputar cepat, dan harga jualnya mengikuti pasokan harian.'
        ],
        [
          'Ayam layer (petelur)',
          'Ayam yang dipelihara untuk telurnya. Masa produksi berlangsung lebih dari satu tahun, sehingga keputusan pakan dan kesehatan berpengaruh panjang terhadap hasil.'
        ],
        [
          'Ayam kampung dan ayam lokal',
          'Pemeliharaan lebih lambat tumbuh, sering dijual sebagai ayam hidup dengan harga per ekor. Banyak dijadikan usaha sampingan karena pakan dapat memanfaatkan sumber lokal.'
        ],
        [
          'Itik dan bebek',
          'Termasuk unggas air. Dipelihara untuk telur maupun daging, dengan kebutuhan kolam dan kualitas air yang menjadi faktor utama.'
        ],
        [
          'Puyuh',
          'Unggas kecil dengan siklus produksi telur yang cepat. Populer sebagai usaha skala rumah karena kebutuhan ruang dan modal awal lebih kecil.'
        ]
      ]
    },
    {
      id: 'produk',
      h: 'Yang diambil dari unggas',
      p: [
        'Hasil utama usaha unggas ada tiga. Daging dijual dalam bentuk karkas, potongan, atau ayam hidup. Telur dijual per kilogram atau per butir, dan harganya bergerak lebih cepat daripada daging karena tidak dapat disimpan lama. Bulu dan kotoran menjadi hasil samping; kotoran yang difermentasi dipakai sebagai pupuk, sedangkan bulu punya pasar yang jauh lebih terbatas.',
        'Nilai jual paling besar tetap berasal dari daging dan telur. Karena itu hampir seluruh keputusan teknis di kandang, mulai dari pakan, vaksinasi, sampai ventilasi, diarahkan ke dua hal itu: menekan biaya per kilogram daging atau per butir telur, dan menekan angka kematian.'
      ]
    },
    {
      id: 'harga',
      h: 'Mengapa harga unggas bergerak setiap hari',
      p: [
        'Harga ayam dan telur ditentukan oleh pertemuan pasokan harian dengan permintaan pasar, bukan oleh satu harga nasional. Panen yang menumpuk di satu wilayah menekan harga di wilayah itu saja, sementara wilayah lain bisa tetap tinggi karena distribusi terlambat. Karena itu membandingkan harga antarwilayah tanpa memperhatikan tanggal dan satuan sering menyesatkan.',
        'Di unggas.net, setiap angka harga disertai sumber, wilayah, satuan, tipe harga, dan tanggal pencatatan. Kalau sumber resmi belum menerbitkan angka baru, kami tidak mengisi kekosongan dengan perkiraan.'
      ],
      link: ['/harga', 'Lihat harga unggas hari ini']
    },
    {
      id: 'memulai',
      h: 'Langkah pertama kalau baru mau mulai',
      p: [
        'Urutan yang paling sering disarankan ke pemula: tentukan dulu mau jual apa, telur atau daging, karena keduanya menuntut kandang dan bibit yang berbeda. Setelah itu hitung kebutuhan pakan per hari, baru tentukan jumlah bibit yang sanggup dirawat. Membalik urutan ini, membeli bibit besar-besaran lalu mencari pakan, adalah penyebab paling umum usaha berhenti di siklus pertama.',
        'Untuk ayam pedaging, persiapan kandang dan pemanas sebelum bibit datang menentukan hasil akhir lebih besar daripada merek pakannya. Untuk ayam petelur, pencatatan harian menjadi alat utama karena produksi turun perlahan dan sulit terlihat tanpa angka.'
      ],
      link: ['/panduan', 'Buka pusat panduan']
    }
  ];

  const FAQ = [
    [
      'Apa perbedaan unggas dan ternak?',
      'Ternak mencakup semua hewan yang dipelihara untuk diambil hasilnya, termasuk sapi, kambing, dan babi. Unggas hanya mencakup kelompok burung, misalnya ayam, itik, dan puyuh.'
    ],
    [
      'Apakah unggas air butuh kolam?',
      'Tidak selalu. Itik dan bebek dapat dipelihara tanpa kolam, tetapi kualitas air minum dan kebersihan litter menjadi lebih penting karena unggas air lebih mudah kotor.'
    ],
    [
      'Kenapa harga telur lebih sering berubah daripada harga daging?',
      'Telur tidak dapat disimpan lama, sehingga penjual harus melepas stok cepat. Pasokan yang datang bersamaan langsung menekan harga di pasar setempat.'
    ],
    [
      'Apakah data harga di unggas.net bisa dipakai sebagai acuan resmi?',
      'Tidak. Data kami adalah rangkuman dari sumber resmi yang ditautkan pada tiap angka. Untuk keperluan kontrak atau laporan, rujuk langsung penerbit aslinya.'
    ]
  ];

  const faqLd = `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map(([q, a]) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a }
    }))
  }).replace(/</g, '\\u003c')}</script>`;

  const breadcrumbLd = `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Beranda', item: 'https://unggas.net/' },
      { '@type': 'ListItem', position: 2, name: 'Apa itu unggas', item: 'https://unggas.net/apa-itu-unggas' }
    ]
  }).replace(/</g, '\\u003c')}</script>`;

  const toc = SECTIONS.map((s) => `<a href="#${s.id}">${esc(s.h)}</a>`).join('');

  const body =
    heading(
      'Dasar',
      'Apa itu unggas',
      'Penjelasan singkat tentang unggas, jenis yang diternakkan di Indonesia, dan hal yang perlu diketahui sebelum mulai beternak.'
    ) +
    `<nav class="guide-toc" aria-label="Isi halaman"><strong>Isi halaman</strong>${toc}</nav>` +
    SECTIONS.map((s) => {
      const paras = s.p.map((t) => `<p>${esc(t)}</p>`).join('');
      const list = s.list ? `<dl class="def-list">${s.list.map(([t, d]) => `<dt>${esc(t)}</dt><dd>${esc(d)}</dd>`).join('')}</dl>` : '';
      const link = s.link ? `<p><a class="button" href="${s.link[0]}">${esc(s.link[1])} ↗</a></p>` : '';
      return `<section class="section" id="${s.id}"><h2>${esc(s.h)}</h2>${paras}${list}${link}</section>`;
    }).join('') +
    `<section class="section" id="tanya-jawab"><h2>Pertanyaan yang sering muncul</h2>${FAQ.map(
      ([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`
    ).join('')}</section>` +
    `<section class="section"><h2>Lanjut ke data dan panduan</h2><p>Halaman ini hanya pengantar. Angka harga harian ada di halaman harga, dan langkah teknis per komoditas ada di pusat panduan.</p><p><a class="button" href="/harga">Harga unggas</a> <a class="button" href="/panduan/pemula">Panduan pemula</a> <a class="button" href="/berita">Berita perunggasan</a></p></section>`;

  app.get('/apa-itu-unggas', (req, res) => {
    res.send(
      layout('Apa itu unggas: pengertian, jenis, dan cara memulai beternak', body, '/apa-itu-unggas', {
        desc: 'Unggas adalah burung yang diternakkan untuk daging dan telur. Kenali jenisnya di Indonesia (broiler, layer, kampung, itik, puyuh) dan langkah awal memulai usaha.',
        extraLd: faqLd + breadcrumbLd
      })
    );
  });
};
