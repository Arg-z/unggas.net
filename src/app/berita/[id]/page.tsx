import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { beritaTanpaPengulangan, labelKategori, slugKategori, tanggalPanjang, waktuLengkap } from "@/lib/portal";
import { BarisRingkas } from "@/components/portal/KartuBerita";

export const dynamic = "force-dynamic";

async function ambil(id: string) {
  const angka = Number(id);
  if (!Number.isSafeInteger(angka) || angka <= 0) return null;
  return prisma.berita.findUnique({ where: { id: angka } });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const berita = await ambil(id);
  if (!berita) return { title: "Berita tidak ditemukan" };
  return {
    title: berita.judul,
    alternates: { canonical: `https://unggas.net/berita/${berita.id}` },
    description: berita.ringkasan ?? `Berita perunggasan dari ${berita.sumber}.`,
  };
}

export default async function HalamanBerita({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const berita = await ambil(id);
  if (!berita) notFound();

  const calonTerkait = await prisma.berita.findMany({
    where: { kategori: berita.kategori, id: { not: berita.id } },
    orderBy: { terbitPada: "desc" },
    take: 18,
  });

  const terkait = beritaTanpaPengulangan(calonTerkait, 5, [berita]);

  return (
    <div className="grid gap-10 pb-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <article className="portal-article min-w-0">
        <Link
          href="/berita"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-soft hover:text-ink-strong"
        >
          <span aria-hidden>←</span> Arsip berita
        </Link>

        <p className="mt-6 flex flex-wrap items-center gap-x-3 text-[11.5px] font-bold uppercase tracking-[0.08em] text-accent-ink">
          <Link className="hover:underline" href={`/kategori/${slugKategori(berita.kategori)}`}>
            {labelKategori(berita.kategori)}
          </Link>
          <span aria-hidden className="text-ink-faint">·</span>
          <span className="font-medium normal-case tracking-normal text-ink-faint">
            {berita.sumber} ·{" "}
            <time dateTime={berita.terbitPada.toISOString()}>
              {tanggalPanjang(berita.terbitPada)}, {waktuLengkap(berita.terbitPada)}
            </time>
          </span>
        </p>

        <h1 className="mt-3 font-serif text-[clamp(28px,4vw,46px)] font-semibold leading-[1.08] tracking-[-0.01em] text-ink-strong">
          {berita.judul}
        </h1>

        {berita.ringkasan && (
          <p className="mt-5 max-w-[68ch] text-[16.5px] leading-relaxed text-ink-soft">
            {berita.ringkasan}
          </p>
        )}

        <div className="mt-8 border-t border-border pt-6">
          <a
            href={berita.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-flex min-h-11 items-center gap-2 bg-accent px-5 text-[14px] font-semibold text-on-accent transition-colors hover:bg-accent-hover"
          >
            Baca selengkapnya di {berita.sumber}
            <span aria-hidden>↗</span>
          </a>
          <p className="mt-3 text-[12.5px] text-ink-faint">
            Artikel lengkap tersedia di situs penerbit dan dibuka di tab baru.
          </p>
        </div>
      </article>

      <aside className="space-y-6">
        {terkait.length > 0 && (
          <section aria-labelledby="judul-terkait" className="border border-border">
            <header className="border-b border-border px-4 py-3">
              <h2
                id="judul-terkait"
                className="text-[13px] font-bold uppercase tracking-[0.08em] text-ink-strong"
              >
                Berita {labelKategori(berita.kategori).toLowerCase()} lain
              </h2>
            </header>
            <div className="px-4">
              {terkait.map((b) => (
                <BarisRingkas key={b.id} berita={b} />
              ))}
            </div>
          </section>
        )}
        <Link
          href={`/kategori/${slugKategori(berita.kategori)}`}
          className="block border border-border px-4 py-3 text-[13px] font-semibold text-accent-ink hover:bg-wash"
        >
          Lihat semua {labelKategori(berita.kategori).toLowerCase()} →
        </Link>
      </aside>
    </div>
  );
}
