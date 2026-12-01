import Link from "next/link";
import { prisma } from "@/lib/db";
import { waktuBerita } from "@/lib/portal";

export const metadata = { title: "Halaman tidak ditemukan" };
export const dynamic = "force-dynamic";

export default async function TidakKetemu() {
  // Tautan yang salah biasanya berarti halaman sudah pindah. Berita terbaru
  // adalah jalan keluar yang jujur, bukan hiasan.
  const terbaru = await prisma.berita.findMany({
    orderBy: { terbitPada: "desc" },
    take: 5,
    select: { id: true, judul: true, sumber: true, terbitPada: true },
  });

  return (
    <main id="konten" tabIndex={-1} className="w-full pb-8">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:gap-16">
        <div>
          <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-accent-ink">404</p>
          <h1 className="mt-2 font-serif text-[30px] font-semibold leading-tight tracking-tight text-ink-strong sm:text-[34px]">
            Halaman ini tidak ada.
          </h1>
          <p className="mt-2 max-w-[46ch] text-[14px] leading-relaxed text-ink-soft">
            Tautannya mungkin salah ketik, atau beritanya sudah lewat masa arsip. Coba lihat
            kabar terbaru.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Link
              href="/berita"
              className="inline-flex min-h-11 items-center bg-accent px-4 text-[14px] font-semibold text-on-accent transition-colors hover:bg-accent-hover"
            >
              Semua berita
            </Link>
            <Link
              href="/harga"
              className="inline-flex min-h-11 items-center border border-control px-4 text-[14px] font-semibold text-ink-strong transition-colors hover:bg-wash"
            >
              Harga hari ini
            </Link>
          </div>
        </div>

        {terbaru.length > 0 && (
          <section
            aria-labelledby="judul-terbaru"
            className="border border-border bg-surface p-4 sm:p-5"
          >
            <h2 id="judul-terbaru" className="text-[12px] font-bold uppercase tracking-[0.08em] text-ink-faint">
              Berita terbaru
            </h2>
            <ul className="mt-1 divide-y divide-rule">
              {terbaru.map((b) => (
                <li key={b.id}>
                  <Link href={`/berita/${b.id}`} className="block py-2.5">
                    <span className="line-clamp-2 font-serif text-[14.5px] font-semibold leading-snug text-ink-strong hover:text-accent-ink">
                      {b.judul}
                    </span>
                    <span className="mt-1 flex items-center gap-1.5 text-[12px] text-ink-faint">
                      <span className="font-medium text-ink-soft">{b.sumber}</span>
                      <span aria-hidden="true">·</span>
                      <time dateTime={b.terbitPada.toISOString()}>{waktuBerita(b.terbitPada)}</time>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
