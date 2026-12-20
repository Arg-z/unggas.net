module.exports = function ({ app, db, layout, heading, esc, date, money, articleRows }) {
  app.get('/kalkulator', (req, res) => {
    const body = `${heading('Alat usaha', 'Kalkulator biaya dan margin', 'Hitung perkiraan biaya broiler per kilogram panen atau margin kotor usaha telur. Hasil mengikuti angka yang Anda masukkan.')}
      <section class="section tool-calculator"><div class="section-head"><h2>HPP broiler</h2><a href="/harga">Lihat data harga →</a></div>
      <form id="broiler-form" class="tool-fields">
      <label>Jumlah DOC<input name="birds" type="number" min="1" step="1" value="1000" required></label>
      <label>Harga DOC per ekor (Rp)<input name="doc" type="number" min="0" step="100" value="7000" required></label>
      <label>Total pakan (kg)<input name="feed" type="number" min="0" step="1" value="3000" required></label>
      <label>Harga pakan per kg (Rp)<input name="feedPrice" type="number" min="0" step="100" value="8500" required></label>
      <label>Biaya lain (Rp)<input name="other" type="number" min="0" step="1000" value="3000000" required></label>
      <label>Bobot panen rata-rata (kg/ekor)<input name="weight" type="number" min="0.1" step="0.01" value="1.8" required></label>
      <label>Perkiraan kematian (%)<input name="mortality" type="number" min="0" max="99" step="0.1" value="4" required></label>
      <button type="submit">Hitung HPP</button></form><p id="broiler-result" class="tool-result" aria-live="polite">Masukkan biaya dan bobot panen untuk menghitung HPP per kg.</p>
      <p class="note">Perkiraan sederhana: DOC + pakan + biaya lain, dibagi estimasi kilogram panen setelah kematian. Belum mencakup pembiayaan dan penyusutan kecuali dimasukkan ke biaya lain.</p></section>
      <section class="section tool-calculator"><div class="section-head"><h2>Margin kotor telur</h2></div>
      <form id="egg-form" class="tool-fields"><label>Jumlah telur terjual (butir)<input name="eggs" type="number" min="1" step="1" value="10000" required></label>
      <label>Harga jual per butir (Rp)<input name="sell" type="number" min="0" step="100" value="2000" required></label>
      <label>Biaya produksi periode ini (Rp)<input name="cost" type="number" min="0" step="1000" value="12000000" required></label>
      <button type="submit">Hitung margin</button></form><p id="egg-result" class="tool-result" aria-live="polite">Masukkan jumlah telur, harga jual, dan biaya untuk menghitung margin kotor.</p>
      <p class="note">Margin kotor tidak sama dengan laba bersih. Masukkan semua biaya produksi yang ingin diperhitungkan.</p></section>
      <script>(()=>{const rupiah=n=>'Rp '+Math.round(n).toLocaleString('id-ID');const form=document.querySelector('#broiler-form');form.addEventListener('submit',e=>{e.preventDefault();const d=Object.fromEntries(new FormData(form));const birds=+d.birds*(1-(+d.mortality/100));const kg=birds*(+d.weight);const total=(+d.birds*+d.doc)+(+d.feed*+d.feedPrice)+(+d.other);document.querySelector('#broiler-result').textContent=kg>0?'Estimasi '+Math.round(birds).toLocaleString('id-ID')+' ekor panen · HPP '+rupiah(total/kg)+' per kg':'Periksa kembali jumlah bobot panen.'});const egg=document.querySelector('#egg-form');egg.addEventListener('submit',e=>{e.preventDefault();const d=Object.fromEntries(new FormData(egg));const revenue=+d.eggs*+d.sell;const margin=revenue-(+d.cost);document.querySelector('#egg-result').textContent='Omzet '+rupiah(revenue)+' · margin kotor '+rupiah(margin)+' ('+(revenue?((margin/revenue)*100).toFixed(1):'0')+'%)'});})();</script>`;
    res.send(
      layout('Kalkulator usaha', body, req.path, {
        desc: 'Kalkulator HPP broiler dan margin kotor telur berbasis biaya yang dimasukkan pengguna.'
      })
    );
  });

  app.get('/pantauan-penyakit', async (req, res) => {
    const { rows } = await db.query(
      `SELECT id,title,slug,summary,source_name,published_at,category,source_scope,language,content_kind
       FROM articles WHERE visible=true AND published_at > now() - interval '90 days'
       AND (title || ' ' || summary) ~* '(avian influenza|bird flu|flu burung|AI H5|Newcastle|NDV|Gumboro|infectious bursal|biosecurity|biosekuriti|penyakit unggas|vaksinasi)'
       ORDER BY published_at DESC,id DESC LIMIT 30`
    );
    const body = `${heading('Kesehatan unggas', 'Pantauan penyakit', 'Berita dan pembaruan terkait penyakit unggas dari sumber yang tercatat di portal.')}
      <p class="note">Daftar ini merangkum pemberitaan, bukan konfirmasi wabah atau peta kasus. Periksa sumber dan tanggal artikel; untuk diagnosis dan tindakan kandang, hubungi dokter hewan atau otoritas setempat.</p>
      <section class="section"><div class="section-head"><h2>Pembaruan 90 hari terakhir</h2><a href="/panduan/kesehatan">Panduan kesehatan →</a></div>${articleRows(rows)}</section>`;
    res.send(
      layout('Pantauan penyakit unggas', body, req.path, {
        desc: 'Pembaruan pemberitaan penyakit dan kesehatan unggas dengan sumber dan tanggal publikasi.'
      })
    );
  });
};
