import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: { absolute: "Kebijakan Privasi — unggas.net" },
  description:
    "Data apa yang disimpan unggas.net, untuk apa, dan bagaimana cara memintanya dihapus.",
  alternates: { canonical: "https://unggas.net/privasi" },
};

const BAGIAN = [
  {
    judul: "Data yang kami simpan",
    isi: [
      "Akun: username, alamat email, kata sandi dalam bentuk hash, dan status verifikasi email. Kami tidak menyimpan kata sandi asli.",
      "Konten: judul diskusi, isi balasan, suka, dan notifikasi yang terkait dengan akunmu.",
      "Sesi: cookie bernama unggas_session berisi token acak, berlaku 30 hari. Di server hanya disimpan hash SHA-256 token beserta waktu kedaluwarsanya. Token verifikasi dan pemulihan akun juga hanya disimpan sebagai hash.",
      "Data teknis: alamat IP, perangkat, dan halaman yang dibuka dapat dicatat oleh server dan Cloudflare untuk keamanan serta statistik kunjungan. Kami memakai Cloudflare Web Analytics untuk statistik agregat, bukan untuk iklan.",
    ],
  },
  {
    judul: "Untuk apa data dipakai",
    isi: [
      "Menjalankan forum: menampilkan diskusi, mencatat balasan, mengirim notifikasi di dalam situs, dan mengenali akunmu saat kamu kembali.",
      "Mengirim email transaksional, yaitu verifikasi alamat email dan — saat fiturnya tersedia — pemulihan akun.",
      "Mencegah penyalahgunaan, seperti akun ganda, spam, dan akses tanpa izin.",
    ],
  },
  {
    judul: "Yang tidak kami lakukan",
    isi: [
      "Kami tidak menjual atau menyewakan data pribadi.",
      "Kami tidak memasang iklan pihak ketiga dan tidak mengirim email promosi tanpa permintaan.",
    ],
  },
  {
    judul: "Di mana data disimpan",
    isi: [
      "Database PostgreSQL berjalan di server AWS. Email dikirim lewat Amazon SES. Cloudflare menangani DNS, CDN, dan perlindungan situs. Data hanya diserahkan ke pihak tersebut sejajar dengan kebutuhan operasional di atas.",
    ],
  },
  {
    judul: "Hak kamu",
    isi: [
      "Kamu bisa meminta salinan data, meminta pembetulan, atau meminta akun dan kontennya dihapus. Karena belum ada tombol penghapusan mandiri, kirim permintaan ke halo@unggas.net dan kami proses manual.",
      "Konten yang sudah dibalas orang lain mungkin tetap tampil sebagai riwayat diskusi; kami akan menjelaskan hal itu bila kamu mengajukan penghapusan.",
    ],
  },
  {
    judul: "Anak-anak",
    isi: [
      "Forum ini ditujukan untuk peternak dan tidak dirancang untuk anak di bawah 13 tahun. Kalau kamu menemukan akun anak di bawah usia itu, kabari kami lewat email.",
    ],
  },
];

export default function Privasi() {
  return (
    <main id="konten" tabIndex={-1} className="w-full py-4 sm:py-8">
      <div className="max-w-[760px]">
        <p className="label-aksen">Kebijakan Privasi</p>
        <h1 className="mt-2 font-display text-[34px] font-semibold leading-[1.06] tracking-[-0.03em] text-ink-strong sm:text-[42px]">
          Data yang kami simpan
        </h1>
        <p className="mt-4 max-w-[62ch] text-[15.5px] leading-[1.65] text-ink-soft">
          Berlaku sejak 23 November 2026. Kebijakan ini menjelaskan apa yang terjadi dengan data
          kamu di unggas.net. Pertanyaan bisa dikirim ke{" "}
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
            Perubahan kebijakan
          </h2>
          <p className="mt-3 max-w-[62ch] text-[15.5px] leading-[1.65] text-ink-soft">
            Kalau kebijakan ini berubah, tanggal di atas ikut diperbarui. Versi sebelumnya bisa
            diminta lewat email.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href="/tentang" className="btn btn-outline btn-lg">
              Tentang unggas.net
            </Link>
            <Link href="/ketentuan" className="btn btn-outline btn-lg">
              Ketentuan penggunaan
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
