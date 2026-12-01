import Link from "next/link";
import { labelKategori, waktuBerita } from "@/lib/portal";

type Berita = {
  id: number;
  judul: string;
  ringkasan: string | null;
  sumber: string;
  kategori: string;
  terbitPada: Date;
};

function Chip({ kategori }: { kategori: string }) {
  return (
    <span className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-accent-ink">
      {labelKategori(kategori)}
    </span>
  );
}

function Meta({ b }: { b: Berita }) {
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-2 text-[12.5px] text-ink-faint">
      <span className="font-medium text-ink-soft">{b.sumber}</span>
      <span aria-hidden>·</span>
      <time dateTime={b.terbitPada.toISOString()}>{waktuBerita(b.terbitPada)}</time>
    </p>
  );
}

export function KartuHero({ berita }: { berita: Berita }) {
  return (
    <article className="portal-lead group">
      <Chip kategori={berita.kategori} />
      <h2 className="front-headline font-display text-ink-strong">
        <Link
          href={`/berita/${berita.id}`}
          className="decoration-accent/40 decoration-2 underline-offset-[6px] hover:underline"
        >
          {berita.judul}
        </Link>
      </h2>
      {berita.ringkasan && (
        <p className="mt-4 max-w-[62ch] text-[15.5px] leading-relaxed text-ink-soft">
          {berita.ringkasan}
        </p>
      )}
      <Meta b={berita} />
    </article>
  );
}

export function KartuSedang({ berita }: { berita: Berita }) {
  return (
    <article className="portal-brief">
      <Chip kategori={berita.kategori} />
      <h3 className="mt-1.5 font-serif text-[21px] font-semibold leading-snug tracking-tight text-ink-strong">
        <Link
          href={`/berita/${berita.id}`}
          className="decoration-accent/40 decoration-2 underline-offset-4 hover:underline"
        >
          {berita.judul}
        </Link>
      </h3>
      <Meta b={berita} />
    </article>
  );
}

export function BarisBerita({ berita, indeks }: { berita: Berita; indeks: number }) {
  return (
    <article className="grid grid-cols-[2.5rem_1fr] gap-x-3 gap-y-1 border-t border-rule py-3.5 sm:grid-cols-[3rem_1fr_auto] sm:items-baseline">
      <span className="tabular text-[13px] font-medium text-ink-faint">
        {String(indeks + 1).padStart(2, "0")}
      </span>
      <h3 className="min-w-0 font-serif text-[17.5px] font-semibold leading-snug text-ink-strong">
        <Link
          href={`/berita/${berita.id}`}
          className="decoration-accent/40 decoration-2 underline-offset-4 hover:underline"
        >
          {berita.judul}
        </Link>
        <span className="mt-1 block text-[12px] font-normal text-ink-faint sm:hidden">
          {berita.sumber} · {waktuBerita(berita.terbitPada)}
        </span>
      </h3>
      <p className="hidden items-baseline gap-2 text-[12.5px] text-ink-faint sm:flex">
        <span className="font-medium text-ink-soft">{berita.sumber}</span>
        <span aria-hidden>·</span>
        <time dateTime={berita.terbitPada.toISOString()}>{waktuBerita(berita.terbitPada)}</time>
      </p>
      <span className="col-start-2 hidden text-[12px] uppercase tracking-[0.08em] text-accent-ink sm:hidden">
        {labelKategori(berita.kategori)}
      </span>
    </article>
  );
}

export function KartuKategori({ berita }: { berita: Berita }) {
  return (
    <article className="grid gap-1 border-t border-rule py-4 sm:grid-cols-[7rem_1fr] sm:gap-4">
      <p className="text-[12px] leading-snug text-ink-faint">
        <time dateTime={berita.terbitPada.toISOString()}>{waktuBerita(berita.terbitPada)}</time>
      </p>
      <div>
        <h3 className="font-serif text-[18.5px] font-semibold leading-snug text-ink-strong">
          <Link
            href={`/berita/${berita.id}`}
            className="decoration-accent/40 decoration-2 underline-offset-4 hover:underline"
          >
            {berita.judul}
          </Link>
        </h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[12.5px] text-ink-faint">
          <span className="font-medium text-ink-soft">{berita.sumber}</span>
          <span aria-hidden>·</span>
          <span className="uppercase tracking-[0.08em] text-accent-ink">
            {labelKategori(berita.kategori)}
          </span>
        </p>
      </div>
    </article>
  );
}


/** Baris ringkas untuk sidebar sempit: judul + sumber, tanpa kolom nomor. */
export function BarisRingkas({ berita }: { berita: Berita }) {
  return (
    <article className="border-t border-rule py-3 first:border-0">
      <h3 className="font-serif text-[15px] font-semibold leading-snug text-ink-strong">
        <Link
          href={`/berita/${berita.id}`}
          className="decoration-accent/40 decoration-2 underline-offset-4 hover:underline"
        >
          {berita.judul}
        </Link>
      </h3>
      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11.5px] text-ink-faint">
        <span className="font-medium text-ink-soft">{berita.sumber}</span>
        <span aria-hidden>·</span>
        <time dateTime={berita.terbitPada.toISOString()}>{waktuBerita(berita.terbitPada)}</time>
      </p>
    </article>
  );
}
