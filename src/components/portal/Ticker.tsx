import Link from "next/link";

type Butir = { id: number; judul: string };

/** Bilah berita terkini di bawah masthead — statis, satu baris, bisa digeser. */
export function Ticker({ butir }: { butir: Butir[] }) {
  if (!butir.length) return null;

  return (
    <section
      aria-label="Berita terkini"
      className="border-b border-border bg-wash/60"
    >
      <div className="mx-auto flex max-w-[1240px] items-center gap-3 px-4 py-2 md:px-6">
        <span className="shrink-0 text-[11px] font-bold uppercase tracking-[0.12em] text-accent-ink">
          Terkini
        </span>
        <ul className="no-scrollbar flex min-w-0 flex-1 items-center gap-6 overflow-x-auto text-[12.5px]">
          {butir.map((b) => (
            <li key={b.id} className="shrink-0 max-w-[46ch] truncate">
              <Link
                href={`/berita/${b.id}`}
                className="text-ink-soft transition-colors hover:text-ink-strong"
              >
                {b.judul}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
