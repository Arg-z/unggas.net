import Link from "next/link";
import { rupiah, tanggalSingkat } from "@/lib/portal";

export type RingkasHarga = {
  komoditas: "TELUR" | "DAGING_AYAM";
  rata: number;
  perubahan: number | null;
  tanggal: Date;
};

const NAMA: Record<RingkasHarga["komoditas"], string> = {
  TELUR: "Telur ayam ras",
  DAGING_AYAM: "Daging ayam ras",
};

function Satu({ h }: { h: RingkasHarga }) {
  const naik = h.perubahan !== null && h.perubahan > 0;
  const turun = h.perubahan !== null && h.perubahan < 0;

  return (
    <div className="market-quote">
      <p className="text-sm font-semibold text-ink-soft">
        {NAMA[h.komoditas]}
      </p>
      <div className="mt-1 flex items-baseline gap-2">
        <p className="tabular font-serif text-[30px] font-semibold leading-none text-ink-strong">
          {rupiah(h.rata)}
        </p>
        <span className="text-[12px] text-ink-faint">/kg</span>
        {h.perubahan !== null && (
          <span
            className={`tabular ml-auto text-[12.5px] font-semibold ${
              naik ? "text-danger" : turun ? "text-accent-ink" : "text-ink-faint"
            }`}
          >
            {naik ? "▲" : turun ? "▼" : "•"} {Math.abs(h.perubahan).toLocaleString("id-ID")}%
          </span>
        )}
      </div>
      <p className="mt-1 text-xs text-ink-faint">Data {tanggalSingkat(h.tanggal)}</p>
    </div>
  );
}

export function PanelHarga({ daftar }: { daftar: RingkasHarga[] }) {
  if (!daftar.length) return null;

  return (
    <section aria-labelledby="judul-harga" className="market-strip">
      <header>
        <h2 id="judul-harga">Harga pasar</h2>
        <p className="mt-1 text-sm text-ink-faint">Rata-rata provinsi / PIHPS BI</p>
      </header>
      {daftar.map((h) => <Satu key={h.komoditas} h={h} />)}
      <Link href="/harga" className="newsroom-link market-strip-link">Semua provinsi</Link>
    </section>
  );
}
