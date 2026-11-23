import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: { absolute: "Tentang unggas.net — Forum Peternak Unggas Indonesia" },
  description:
    "unggas.net adalah forum peternak unggas Indonesia. Apa yang dibangun, untuk siapa, bagaimana cara kerjanya, dan bagaimana menghubungi kami.",
  alternates: { canonical: "https://unggas.net/tentang" },
  openGraph: {
    title: "Tentang unggas.net",
    description:
      "Forum peternak unggas Indonesia: tempat bertanya dan berbagi pengalaman beternak.",
    url: "https://unggas.net/tentang",
    siteName: "unggas.net",
    locale: "id_ID",
    type: "website",
  },
};

// Satu simpul Organization supaya mesin pencari dan peninjau menghubungkan
// nama, situs, email, dan Halaman Facebook sebagai entitas yang sama.
const ORGANISASI = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "unggas.net",
  url: "https://unggas.net",
  logo: "https://unggas.net/icon.png",
  email: "halo@unggas.net",
  foundingDate: "2026-09",
  description:
    "Forum peternak unggas Indonesia: tempat bertanya dan berbagi pengalaman beternak.",
  sameAs: ["https://www.facebook.com/profile.php?id=61596703957344"],
};

const FAKTA = [
  { label: "Berdiri", isi: "September 2026" },
  { label: "Bahasa", isi: "Indonesia" },
  { label: "Pengguna", isi: "Peternak unggas skala kecil dan menengah" },
  { label: "Kontak", isi: "halo@unggas.net" },
];

const FITUR = [
  "Setiap pertanyaan punya halaman sendiri dan tautan tetap, jadi bisa dibuka lagi kapan saja.",
  "Pencarian judul diskusi, supaya pertanyaan yang sama tidak diulang terus.",
  "Username, bukan nama asli. Peternak bisa membuka angka produksi kandangnya tanpa membuka identitasnya.",
  "Balasan, suka, dan notifikasi untuk diskusi yang diikuti.",
  "Admin bisa menyembunyikan diskusi atau balasan yang menyesatkan.",
  "Ringan di ponsel dan koneksi lambat, karena itu perangkat yang dipakai di kandang.",
];

const RENCANA = [
  "Profil kandang dan catatan produksi: FCR, hen-day, mortalitas. Supaya saran bisa dibandingkan dengan angka, bukan perasaan.",
  "Penanda ahli untuk dokter hewan, penyuluh, dan nutritionist yang mau menjawab.",
  "Pasar untuk pakan, DOC, dan peralatan.",
];

export default function Tentang() {
  return (
    <main id="konten" tabIndex={-1} className="w-full py-4 sm:py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ORGANISASI) }}
      />
      <div className="max-w-[760px]">
        <p className="label-aksen">Tentang</p>

        <h1 className="mt-2 font-display text-[36px] font-semibold leading-[1.04] tracking-[-0.03em] text-ink-strong sm:text-[46px]">
          unggas<span className="text-ink-faint">.net</span>
        </h1>

        <p className="mt-4 max-w-[60ch] text-[18px] leading-[1.6] text-ink-soft">
          Forum peternak unggas Indonesia. Tempat bertanya dan berbagi pengalaman beternak, dari
          puyuh dan ayam kampung sampai layer, broiler, bebek, dan entok.
        </p>

        <dl className="mt-8 grid gap-x-10 gap-y-5 border-y border-border py-6 sm:grid-cols-2">
          {FAKTA.map((f) => (
            <div key={f.label}>
              <dt className="text-[12.5px] font-medium text-ink-faint">{f.label}</dt>
              <dd className="mt-1 text-[15px] font-medium text-ink-strong">{f.isi}</dd>
            </div>
          ))}
        </dl>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-ink-strong">
            Kenapa dibuat
          </h2>
          <p className="mt-3 max-w-[62ch] text-[15.5px] leading-[1.65] text-ink-soft">
            Peternak biasanya bertanya di grup WhatsApp atau Facebook. Jawabannya cepat, tapi
            tenggelam oleh percakapan lain: tidak bisa dicari lagi, tidak bisa dibagikan, dan
            pembaca tidak tahu siapa yang menjawab. Keputusan soal ransum, vaksin, atau litter pun
            diambil dari ingatan dan tebakan. Satu langkah yang salah bisa menghabiskan satu siklus
            produksi.
          </p>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-ink-strong">
            Apa yang ada di dalamnya
          </h2>
          <ul className="mt-4 space-y-3">
            {FITUR.map((isi) => (
              <li key={isi} className="flex gap-3 text-[15.5px] leading-[1.65] text-ink-soft">
                <span aria-hidden="true" className="mt-[10px] h-1 w-1 shrink-0 rounded-full bg-control" />
                <span>{isi}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-ink-strong">
            Yang sedang dikerjakan
          </h2>
          <ul className="mt-4 space-y-3">
            {RENCANA.map((isi) => (
              <li key={isi} className="flex gap-3 text-[15.5px] leading-[1.65] text-ink-soft">
                <span aria-hidden="true" className="mt-[10px] h-1 w-1 shrink-0 rounded-full bg-control" />
                <span>{isi}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-ink-strong">
            Bagaimana dibangun
          </h2>
          <p className="mt-3 max-w-[62ch] text-[15.5px] leading-[1.65] text-ink-soft">
            Next.js dengan App Router dan React Server Components, TypeScript, PostgreSQL lewat
            Prisma. Email transaksional lewat Amazon SES. Aplikasi berjalan di AWS, dengan
            Cloudflare di depan untuk DNS dan cache.
          </p>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-ink-strong">
            Status
          </h2>
          <p className="mt-3 max-w-[62ch] text-[15.5px] leading-[1.65] text-ink-soft">
            unggas.net dibuka September 2026. Isinya tumbuh dari pertanyaan yang masuk, bukan dari
            konten yang dibeli. Kalau kamu peternak dan punya pertanyaan yang belum terjawab, itu
            bahan yang paling berguna di sini.
          </p>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-ink-strong">
            Kontak
          </h2>
          <p className="mt-3 max-w-[62ch] text-[15.5px] leading-[1.65] text-ink-soft">
            Email ke{" "}
            <a href="mailto:halo@unggas.net" className="link">
              halo@unggas.net
            </a>{" "}
            untuk pertanyaan, laporan, atau kerja sama. Kabar singkat juga kami taruh di{" "}
            <a href="https://www.facebook.com/profile.php?id=61596703957344" rel="me" className="link">
              Facebook
            </a>
            . Untuk ikut berdiskusi, cukup bikin akun.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href="/diskusi" className="btn btn-primary btn-lg">
              Lihat diskusi
            </Link>
            <Link href="/daftar" className="btn btn-outline btn-lg">
              Bikin akun
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
