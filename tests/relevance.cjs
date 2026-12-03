const { test } = require('node:test');
const assert = require('node:assert/strict');
const { relevant } = require('../relevance.cjs');

test('keeps poultry reporting and feed context', () => {
  for (const [title, summary = ''] of [
    ['Harga ayam broiler turun di tingkat peternak'],
    ['WOAH urges stronger surveillance as bird flu outbreaks rise'],
    ['3 human cases of avian flu confirmed in Washington state'],
    ['Bird flu confirmed in Oregon dairy herd for the first time'],
    ['MINERAL: KECIL PENGGUNAANNYA, BESAR PERANNYA', 'Mineral penting dalam nutrisi unggas.'],
    ['Kementan minta industri pakan jaga keterjangkauan harga', 'Biaya pakan menekan peternak ayam rakyat.'],
    ['Harga DOC naik', 'Peternak ayam menanggung kenaikan biaya bibit.'],
    ['Optimizing egg size in commercial layers'],
    ['Harga jagung naik', 'Jagung menjadi bahan pakan unggas.'],
    ['EU expects Mexico to ratify trade deal', 'Pork, chicken and dairy exports seen growing under pact'],
    ['Chicken & Egg Run, PINSAR kampanyekan konsumsi ayam dan telur']
  ])
    assert.equal(relevant(title, summary), true, title);
});

test('rejects culinary, crime, sport and entertainment matches', () => {
  for (const [title, summary = ''] of [
    [
      'Satu Keluarga Penjual Mie Ayam Asal Jateng Tewas Saat Kerusuhan Papua',
      'Gubernur Jateng mengungkapkan tiga korban kerusuhan di Jayapura adalah satu keluarga dari Pati.'
    ],
    ['Penjual soto ayam ditangkap polisi', 'Pelaku ditangkap setelah penyelidikan kasus pencurian.'],
    ['Warung bubur ayam terbakar', 'Kebakaran terjadi di pusat kota.'],
    ['Penggerebekan judi sabung ayam', 'Polisi mengamankan para pemain.'],
    ['Festival telur Paskah meriah', 'Ribuan telur Paskah menghiasi taman kota.'],
    ['Chicken jockey becomes a viral gaming meme'],
    ['Superkomputer Prediksi MU Keok di Newcastle, Kans Menang 24,2 Persen'],
    ['Newcastle vs MU: Kans The Magpies Cetak Sejarah Besar'],
    ['Turkey president meets foreign minister'],
    ['Duck character stars in new animated film'],
    ['Kisah penjual mie ayam', 'Harga mie ayam naik di warung dekat pasar.'],
    ['Peternakan rakyat tumbuh', 'Peternakan sapi, kerbau, kambing, dan unggas menjadi tabungan keluarga.'],
    ['Daerah salurkan bantuan ternak', 'Program budidaya sapi dan unggas mendukung ekonomi desa.']
  ])
    assert.equal(relevant(title, summary), false, title);
});

test('keeps actual poultry supply chains despite culinary or mixed livestock words', () => {
  for (const [title, summary = ''] of [
    ['Harga ayam naik di pasar'],
    ['Produksi telur meningkat'],
    ['Budidaya bebek petelur di kandang'],
    ['Pakan itik untuk peternak'],
    ['Turkey meat exports increase'],
    ['Retailers cut Thanksgiving meal prices despite costlier turkey'],
    ['Industri chicken nuggets perkuat penyerapan ayam broiler'],
    ['Pasokan ayam broiler untuk restoran meningkat'],
    ['Kebakaran kandang ayam milik peternak'],
    ['Kebutuhan pakan meningkat', 'Peternak unggas membutuhkan pakan bermutu.'],
    ['JBS completes Oman multiprotein joint venture', 'Plants will produce beef, poultry and lamb for halal export'],
    ['Global animal protein growth to slow sharply', 'Poultry leads as beef and pork output is set to contract'],
    ["Sauder's Eggs adds ethically hatched and full beak labels"],
    ['Chicken is Venezuela’s cheapest meat, well below beef and pork'],
    ['Philippine chicken output rises as hog sector rebuilds'],
    ['Celebrating 90 Years Around the World', 'Hy-Line delivers high-performing layers to egg producers worldwide.']
  ])
    assert.equal(relevant(title, summary), true, title);
});

test('rejects incidental mentions, publisher names and ambiguous words', () => {
  for (const [title, summary = ''] of [
    ['Laboratorium Medion Pertahankan Akreditasi', 'POULTRYINDONESIA, Jakarta – Laboratorium memperluas pengujian.'],
    ['Perkembangan ekonomi daerah', 'Poultry Indonesia melaporkan pembangunan jalan baru.'],
    ['Cattle industry update', 'The Poultry Site reports on cattle growth.'],
    ['Peternakan rakyat mengentaskan kemiskinan', 'Ternak sapi, kerbau, kambing, dan unggas menjadi tabungan keluarga.'],
    ['Sapi Holstein di Indonesia', 'Peternakan sapi berkembang di dekat peternakan ayam.'],
    ['Resep ayam goreng lezat'],
    ['Artis membuka restoran ayam'],
    ['Resep telur untuk menu sarapan'],
    ['New software layer released'],
    ['DOC file format updated'],
    ['Pengembangan kawasan layang', 'Pembangunan jalan baru di kota.'],
    ['Tips biosekuriti peternakan sapi']
  ])
    assert.equal(relevant(title, summary), false, title);
});
