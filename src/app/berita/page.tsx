import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { KATEGORI, kategoriDariSlug, labelKategori, slugKategori } from "@/lib/portal";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Arsip berita perunggasan",
  description: "Cari berita perunggasan Indonesia berdasarkan kata kunci dan topik.",
  alternates: { canonical: "https://unggas.net/berita" },
};

const UKURAN_HALAMAN = 24;
const formatTanggal = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

export default async function SemuaBerita({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; topik?: string | string[]; halaman?: string | string[] }>;
}) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const kategori = typeof params.topik === "string" ? kategoriDariSlug(params.topik) : null;
  const halamanDiminta = Number(params.halaman);
  const kataKunci = q.replace(/[\\%_]/g, "\\$&");
  const where = {
    ...(kategori ? { kategori } : {}),
    ...(q ? {
      OR: [
        { judul: { contains: kataKunci, mode: "insensitive" as const } },
        { sumber: { contains: kataKunci, mode: "insensitive" as const } },
      ],
    } : {}),
  };
  const total = await prisma.berita.count({ where });
  const terakhir = Math.max(1, Math.ceil(total / UKURAN_HALAMAN));
  const halaman = Number.isSafeInteger(halamanDiminta)
    ? Math.min(terakhir, Math.max(1, halamanDiminta))
    : 1;
  const berita = await prisma.berita.findMany({
    where,
    orderBy: [{ terbitPada: "desc" }, { id: "desc" }],
    skip: (halaman - 1) * UKURAN_HALAMAN,
    take: UKURAN_HALAMAN,
    select: { id: true, judul: true, sumber: true, kategori: true, terbitPada: true },
  });

  function tautanHalaman(nomor: number) {
    const filter = new URLSearchParams();
    if (q) filter.set("q", q);
    if (kategori) filter.set("topik", slugKategori(kategori));
    if (nomor > 1) filter.set("halaman", String(nomor));
    return "/berita" + (filter.size ? "?" + filter.toString() : "");
  }

  return (
    <>
      <header className="portal-page-heading">
        <h1 className="portal-title font-serif font-semibold text-ink-strong">Arsip berita</h1>
        <p className="mt-3 text-base text-ink-soft">Cari judul berita atau nama media, lalu pilih topik yang ingin kamu ikuti.</p>
      </header>

      <form id="cari" action="/berita" role="search" className="archive-filter" key={tautanHalaman(halaman)}>
        <label>
          <span>Kata kunci</span>
          <input type="search" name="q" defaultValue={q} maxLength={100} placeholder="Contoh: harga telur" />
        </label>
        <label>
          <span>Topik</span>
          <select name="topik" defaultValue={kategori ? slugKategori(kategori) : ""}>
            <option value="">Semua topik</option>
            {Object.values(KATEGORI).map(({ slug, nama }) => <option key={slug} value={slug}>{nama}</option>)}
          </select>
        </label>
        <button type="submit" className="archive-button">Cari berita</button>
      </form>

      <section aria-labelledby="hasil-berita" className="archive-results">
        <header className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="hasil-berita" className="font-serif text-2xl font-semibold">
            {q || kategori ? "Hasil pencarian" : "Berita terbaru"}
          </h2>
          <p className="text-sm text-ink-soft">{total.toLocaleString("id-ID")} berita</p>
        </header>
        {berita.length === 0 ? (
          <div className="archive-empty">
            <p>Tidak ada berita yang cocok dengan pencarian ini.</p>
            <Link href="/berita" className="newsroom-link mt-3 inline-block">Lihat semua berita</Link>
          </div>
        ) : (
          <ul className="archive-list">
            {berita.map((b) => (
              <li key={b.id}>
                <Link href={`/kategori/${slugKategori(b.kategori)}`} className="newsroom-label hover:underline">
                  {labelKategori(b.kategori)}
                </Link>
                <h3 className="mt-1 font-serif text-xl font-semibold leading-snug text-ink-strong">
                  <Link href={`/berita/${b.id}`} className="hover:underline">{b.judul}</Link>
                </h3>
                <p className="mt-1 text-sm text-ink-faint">
                  {b.sumber} <span aria-hidden>&middot;</span>{" "}
                  <time dateTime={b.terbitPada.toISOString()}>{formatTanggal.format(b.terbitPada)} WIB</time>
                </p>
              </li>
            ))}
          </ul>
        )}
        {terakhir > 1 && (
          <nav aria-label="Halaman arsip" className="archive-pagination">
            <p>Halaman {halaman} dari {terakhir}</p>
            <div className="flex flex-wrap gap-4">
              {halaman > 1 && <Link href={tautanHalaman(halaman - 1)} className="newsroom-link">Sebelumnya</Link>}
              {halaman < terakhir && <Link href={tautanHalaman(halaman + 1)} className="newsroom-link">Berikutnya</Link>}
            </div>
          </nav>
        )}
      </section>
    </>
  );
}
