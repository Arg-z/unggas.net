import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { beritaTanpaPengulangan, rata, waktuLengkap } from "@/lib/portal";
import { KartuHero, KartuSedang } from "@/components/portal/KartuBerita";
import { PanelHarga, type RingkasHarga } from "@/components/portal/PanelHarga";
import { AutoSegarkan } from "@/components/portal/AutoSegarkan";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "unggas.net — Portal Perunggasan Indonesia" },
  description:
    "Kabar harga telur dan ayam, wabah, pakan, dan kebijakan perunggasan Indonesia. Diperbarui langsung dari sumber publik.",
  alternates: { canonical: "https://unggas.net" },
};

const HANYA_PROVINSI = {
  NOT: [{ wilayah: { startsWith: "Kab." } }, { wilayah: { startsWith: "Kota " } }],
};

async function ringkasHarga(komoditas: "TELUR" | "DAGING_AYAM"): Promise<RingkasHarga | null> {
  const terakhir = await prisma.hargaPangan.findFirst({
    where: { komoditas },
    orderBy: { tanggal: "desc" },
    select: { tanggal: true },
  });
  if (!terakhir) return null;

  const [baris, sebelumnya] = await Promise.all([
    prisma.hargaPangan.findMany({ where: { komoditas, tanggal: terakhir.tanggal, ...HANYA_PROVINSI } }),
    prisma.hargaPangan.findFirst({
      where: { komoditas, tanggal: { lt: terakhir.tanggal } },
      orderBy: { tanggal: "desc" },
      select: { tanggal: true },
    }),
  ]);
  const barisLalu = sebelumnya
    ? await prisma.hargaPangan.findMany({
        where: { komoditas, tanggal: sebelumnya.tanggal, ...HANYA_PROVINSI },
      })
    : [];

  const kini = rata(baris.map((b) => b.harga));
  const lalu = rata(barisLalu.map((b) => b.harga));

  return {
    komoditas,
    rata: kini,
    perubahan: lalu ? Math.round(((kini - lalu) / lalu) * 1000) / 10 : null,
    tanggal: terakhir.tanggal,
  };
}

export default async function Beranda() {
  const [calonTerkini, calonWabah, hargaTelur, hargaAyam, terakhirDiambil] = await Promise.all([
    prisma.berita.findMany({ orderBy: { terbitPada: "desc" }, take: 64 }),
    prisma.berita.findMany({
      where: { kategori: "WABAH" },
      orderBy: { terbitPada: "desc" },
      take: 20,
    }),
    ringkasHarga("TELUR"),
    ringkasHarga("DAGING_AYAM"),
    prisma.berita.findFirst({ orderBy: { diambilPada: "desc" }, select: { diambilPada: true } }),
  ]);

  const terbaru = beritaTanpaPengulangan(calonTerkini, 9);
  const wabah = beritaTanpaPengulangan(calonWabah, 3, terbaru);
  const [kepala, ...sisa] = terbaru;
  const dua = sisa.slice(0, 2);
  const daftar = sisa.slice(2, 8);
  const harga = [hargaTelur, hargaAyam].filter((h): h is RingkasHarga => h !== null);
  const diperbarui = terakhirDiambil
    ? waktuLengkap(terakhirDiambil.diambilPada)
    : null;

  return (
    <>
      <h1 className="sr-only">Berita Perunggasan Indonesia</h1>
      <header className="front-edition">
        <h2>Berita utama</h2>
        {diperbarui && <AutoSegarkan diperbarui={diperbarui} />}
      </header>
      <div className="front-feature">
        {kepala ? (
          <KartuHero berita={kepala} />
        ) : (
          <p className="py-6">Belum ada berita untuk ditampilkan.</p>
        )}
        <figure className="front-photo">
          <Image
            src="/peternakan-ayam-arsip.webp"
            alt="Pekerja memberi pakan ayam di dalam kandang"
            width={1120}
            height={746}
            sizes="(min-width: 900px) 42vw, 100vw"
            preload
          />
          <figcaption>Foto arsip, 2015</figcaption>
        </figure>
      </div>

      <div className="front-market">
        {harga.length > 0 ? <PanelHarga daftar={harga} /> : (
          <section className="py-4">
            <h2 className="font-semibold">Harga pasar</h2>
            <p className="mt-2 text-ink-soft">Harga terbaru belum tersedia.</p>
          </section>
        )}
      </div>

      <div className="front-desk">
        <section aria-labelledby="judul-terkini" className="front-latest min-w-0">
          <header className="front-section-heading">
            <h2 id="judul-terkini">Berita terkini</h2>
            <Link href="/berita" className="newsroom-link">Arsip berita</Link>
          </header>
          {[...dua, ...daftar].map((b) => <KartuSedang key={b.id} berita={b} />)}
        </section>

        <aside aria-label="Kesehatan unggas">
          {wabah.length > 0 && (
            <section aria-labelledby="judul-wabah" className="front-health">
              <header className="front-section-heading"><h2 id="judul-wabah">Kesehatan unggas</h2></header>
              <ul className="divide-y divide-rule">
                {wabah.map((b) => (
                  <li key={b.id} className="py-3">
                    <Link href={`/berita/${b.id}`} className="font-serif text-lg font-semibold leading-tight hover:underline">
                      {b.judul}
                    </Link>
                    <p className="mt-1 text-sm text-ink-faint">{b.sumber}</p>
                  </li>
                ))}
              </ul>
              <Link href="/kategori/wabah" className="newsroom-link">Semua berita kesehatan</Link>
            </section>
          )}
        </aside>
      </div>

    </>
  );
}
