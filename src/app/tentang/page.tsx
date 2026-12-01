import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Tentang unggas.net",
  description: "Cara unggas.net mengumpulkan berita dan menyajikan data pasar perunggasan Indonesia.",
  alternates: { canonical: "https://unggas.net/tentang" },
};

export default function Tentang() {
  return (
    <div className="max-w-3xl">
      <header className="portal-page-heading">
        <h1 className="portal-title font-serif font-semibold text-ink-strong">Tentang unggas.net</h1>
        <p className="mt-4 text-xl text-ink-soft">
          unggas.net menghimpun berita dan data pasar perunggasan Indonesia untuk peternak,
          pelaku industri, dan pembaca yang mengikuti sektor ini.
        </p>
      </header>
      <div className="divide-y divide-border">
        <section className="py-6">
          <h2 className="font-serif text-2xl font-semibold">Sumber berita</h2>
          <p className="mt-2 text-lg text-ink-soft">
            Kami menghimpun judul dan ringkasan yang tersedia dari umpan publik media nasional
            dan media industri. Setiap halaman mencantumkan penerbit dan waktu terbit serta
            menautkan pembaca ke artikel lengkap.
          </p>
          <Link href="/berita" className="newsroom-link mt-3 inline-block">Buka arsip berita</Link>
        </section>
        <section className="py-6">
          <h2 className="font-serif text-2xl font-semibold">Data harga</h2>
          <p className="mt-2 text-lg text-ink-soft">
            Harga telur dan daging ayam berasal dari data PIHPS Bank Indonesia melalui
            agregator harga pangan. Halaman harga mencantumkan tanggal data dan provinsi
            yang tercakup.
          </p>
          <Link href="/harga" className="newsroom-link mt-3 inline-block">Lihat harga pasar</Link>
        </section>
        <section className="py-6">
          <h2 className="font-serif text-2xl font-semibold">Kontak dan koreksi</h2>
          <p className="mt-2 text-lg text-ink-soft">
            Untuk melaporkan tautan rusak atau kekeliruan kategori, kirim URL halaman dan
            penjelasan singkat ke <a href="mailto:halo@unggas.net" className="newsroom-link">halo@unggas.net</a>.
          </p>
        </section>
      </div>
    </div>
  );
}
