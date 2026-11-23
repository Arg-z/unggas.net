import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: { absolute: "Ketentuan Penggunaan — unggas.net" },
  description: "Aturan berdiskusi di unggas.net dan batasan informasi yang dibagikan.",
  alternates: { canonical: "https://unggas.net/ketentuan" },
};

const BAGIAN = [
  {
    judul: "Siapa yang boleh pakai",
    isi: [
      "Forum ini terbuka untuk siapa saja yang tertarik beternak unggas. Untuk menulis diskusi dan balasan, kamu perlu akun dengan username dan alamat email yang bisa diverifikasi.",
      "Satu akun mewakili satu orang. Jangan memakai akun orang lain atau mendaftar berulang kali untuk menghindari moderasi.",
    ],
  },
  {
    judul: "Yang tidak boleh dikirim",
    isi: [
      "Spam, iklan berulang, tautan mencurigakan, dan konten yang tidak berkaitan dengan unggas.",
      "Serangan pribadi, ujaran kebencian, data pribadi orang lain, dan informasi yang kamu tahu salah.",
      "Tulisan yang menyamar sebagai dokter hewan atau ahli gizi jika kamu bukan orang yang dimaksud.",
    ],
  },
  {
    judul: "Informasi di forum bukan resep",
    isi: [
      "Balasan di sini adalah pengalaman peternak, bukan diagnosis atau anjuran medis. Angka produksi, dosis vaksin, dan racikan pakan bergantung pada kondisi kandang, wilayah, dan regulasi setempat.",
      "Kalau unggasmu sakit atau kamu ragu soal obat dan vaksin, hubungi dokter hewan atau penyuluh pertanian di daerahmu. Jangan menunda penanganan karena menunggu jawaban di forum.",
    ],
  },
  {
    judul: "Moderasi",
    isi: [
      "Admin dapat menyembunyikan diskusi atau balasan yang melanggar aturan, dan dapat menonaktifkan akun yang terus mengulanginya. Alasan singkat akan diberikan bila memungkinkan.",
      "Konten yang disembunyikan tidak tampil di daftar diskusi, tetapi tautan lama mungkin masih mengarah ke halamannya.",
    ],
  },
  {
    judul: "Konten yang kamu tulis",
    isi: [
      "Kamu tetap memiliki tulisanmu. Dengan memposting, kamu memberi izin kepada unggas.net untuk menampilkannya, menyimpannya, dan menampilkannya kembali di mesin pencari.",
      "Jangan memindahkan tulisan orang lain tanpa izin. Sertakan sumber kalau kamu mengutip data atau gambar dari tempat lain.",
    ],
  },
  {
    judul: "Batas tanggung jawab",
    isi: [
      "unggas.net disediakan apa adanya. Kami berusaha menjaga forum tetap tersedia, tetapi tidak menjamin kelangsungan layanan atau keakuratan setiap jawaban.",
      "Keputusan beternak sepenuhnya ada di tanganmu. Kami tidak bertanggung jawab atas kerugian yang timbul dari informasi yang kamu terapkan di kandang.",
    ],
  },
];

export default function Ketentuan() {
  return (
    <main id="konten" tabIndex={-1} className="w-full py-4 sm:py-8">
      <div className="max-w-[760px]">
        <p className="label-aksen">Ketentuan Penggunaan</p>
        <h1 className="mt-2 font-display text-[34px] font-semibold leading-[1.06] tracking-[-0.03em] text-ink-strong sm:text-[42px]">
          Aturan berdiskusi
        </h1>
        <p className="mt-4 max-w-[62ch] text-[15.5px] leading-[1.65] text-ink-soft">
          Berlaku sejak 23 November 2026. Dengan memakai unggas.net, kamu menyetujui ketentuan
          di bawah ini. Pertanyaan bisa dikirim ke{" "}
          <a href="mailto:halo@unggas.net" className="link">
            halo@unggas.net
          </a>
          .
        </p>

        {BAGIAN.map((bagian) => (
          <section key={bagian.judul} className="mt-10 border-t border-border pt-8">
            <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-ink-strong">
              {bagian.judul}
            </h2>
            <ul className="mt-4 space-y-3">
              {bagian.isi.map((isi) => (
                <li key={isi} className="flex gap-3 text-[15.5px] leading-[1.65] text-ink-soft">
                  <span
                    aria-hidden="true"
                    className="mt-[10px] h-1 w-1 shrink-0 rounded-full bg-control"
                  />
                  <span>{isi}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-ink-strong">
            Hubungi kami
          </h2>
          <p className="mt-3 max-w-[62ch] text-[15.5px] leading-[1.65] text-ink-soft">
            Laporan pelanggaran dan pertanyaan soal ketentuan ini bisa dikirim ke{" "}
            <a href="mailto:halo@unggas.net" className="link">
              halo@unggas.net
            </a>
            . Kebijakan privasi ada di halaman terpisah.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href="/privasi" className="btn btn-outline btn-lg">
              Kebijakan privasi
            </Link>
            <Link href="/tentang" className="btn btn-outline btn-lg">
              Tentang unggas.net
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
