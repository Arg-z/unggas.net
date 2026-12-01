import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { KATEGORI, kategoriDariSlug, labelKategori } from "@/lib/portal";
import { KartuKategori } from "@/components/portal/KartuBerita";

export const dynamic = "force-dynamic";

const DESKRIPSI: Record<string, string> = {
  HARGA: "Pergerakan harga telur, ayam, dan pakan di pasar tradisional maupun modern.",
  WABAH: "Flu burung, penyakit unggas, dan kabar kesehatan hewan dari dalam dan luar negeri.",
  PAKAN: "Jagung, bungkil kedelai, dan biaya pakan yang menentukan margin peternak.",
  KEBIJAKAN: "Regulasi, keputusan pemerintah, dan kebijakan yang menyentuh perunggasan.",
  INDUSTRI: "Peternakan, perusahaan, ekspansi, dan pasar unggas Indonesia.",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const k = kategoriDariSlug(slug);
  if (!k) return { title: "Kategori tidak ditemukan" };
  return {
    title: `Berita ${labelKategori(k)}`,
    description: DESKRIPSI[k],
  };
}

export default async function HalamanKategori({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const k = kategoriDariSlug(slug);
  if (!k) notFound();

  const berita = await prisma.berita.findMany({
    where: { kategori: k },
    orderBy: { terbitPada: "desc" },
    take: 40,
  });

  return (
    <div className="pb-8">
      <header className="border-b-2 border-ink-strong pb-3">
        <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-accent-ink">
          Kategori
        </p>
        <h1 className="mt-1 font-serif text-[clamp(28px,3.6vw,40px)] font-semibold tracking-tight text-ink-strong">
          {labelKategori(k)}
        </h1>
        <p className="mt-1 max-w-[70ch] text-[14px] text-ink-soft">{DESKRIPSI[k]}</p>
      </header>

      <nav aria-label="Kategori lain" className="no-scrollbar mt-4 flex gap-2 overflow-x-auto">
        {Object.entries(KATEGORI).map(([kode, v]) => (
          <Link
            key={kode}
            href={`/kategori/${v.slug}`}
            aria-current={kode === k ? "page" : undefined}
            className={`shrink-0 border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
              kode === k
                ? "border-ink-strong bg-ink-strong text-ground"
                : "border-border text-ink-soft hover:border-ink-faint hover:text-ink-strong"
            }`}
          >
            {v.nama}
          </Link>
        ))}
      </nav>

      <div className="mt-6">
        {berita.length === 0 ? (
          <p className="border border-dashed border-border p-6 text-[14px] text-ink-soft">
            Belum ada berita di kategori ini. Pengumpul berita berjalan tiap 10 menit.
          </p>
        ) : (
          berita.map((b) => <KartuKategori key={b.id} berita={b} />)
        )}
      </div>
    </div>
  );
}
