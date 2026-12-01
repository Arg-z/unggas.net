import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { rata, rupiah, tanggalPanjang } from "@/lib/portal";
import { Sparkline } from "@/components/portal/Sparkline";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Harga telur & ayam per provinsi",
  description:
    "Harga telur ayam ras dan daging ayam ras harian per provinsi dari PIHPS Bank Indonesia.",
};

const KOMODITAS = [
  { kode: "TELUR" as const, nama: "Telur ayam ras" },
  { kode: "DAGING_AYAM" as const, nama: "Daging ayam ras" },
];

// Baris provinsi = nama tanpa awalan "Kab." / "Kota ". Data kab/kota tetap
// tersimpan untuk pemakaian lain, tetapi rata-rata nasional hanya dari provinsi.
const HANYA_PROVINSI = {
  NOT: [{ wilayah: { startsWith: "Kab." } }, { wilayah: { startsWith: "Kota " } }],
};

async function dataHarga() {
  const hasil = [];

  for (const k of KOMODITAS) {
    const terakhir = await prisma.hargaPangan.findFirst({
      where: { komoditas: k.kode },
      orderBy: { tanggal: "desc" },
      select: { tanggal: true },
    });
    if (!terakhir) {
      hasil.push({
        ...k,
        tanggal: null,
        baris: [],
        historis: [] as { tanggal: Date; nilai: number }[],
      });
      continue;
    }

    const batas = new Date(terakhir.tanggal);
    batas.setDate(batas.getDate() - 29);

    const [baris, historis] = await Promise.all([
      prisma.hargaPangan.findMany({
        where: { komoditas: k.kode, tanggal: terakhir.tanggal, ...HANYA_PROVINSI },
        orderBy: { wilayah: "asc" },
      }),
      prisma.hargaPangan.findMany({
        where: { komoditas: k.kode, tanggal: { gte: batas }, ...HANYA_PROVINSI },
        select: { tanggal: true, harga: true },
      }),
    ]);

    const perTanggal = new Map<string, number[]>();
    for (const h of historis) {
      const kunci = h.tanggal.toISOString().slice(0, 10);
      const isi = perTanggal.get(kunci) ?? [];
      isi.push(h.harga);
      perTanggal.set(kunci, isi);
    }
    const deret = [...perTanggal.entries()]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([tgl, xs]) => ({ tanggal: new Date(tgl + "T00:00:00Z"), nilai: rata(xs) }));

    hasil.push({ ...k, tanggal: terakhir.tanggal, baris, historis: deret });
  }

  return hasil;
}

export default async function HalamanHarga() {
  const data = await dataHarga();

  return (
    <div className="pb-8">
      <header className="portal-page-heading">
        <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-accent-ink">
          Harga pasar
        </p>
        <h1 className="portal-title mt-1 font-serif font-semibold text-ink-strong">
          Harga telur &amp; ayam
        </h1>
        <p className="mt-1 max-w-[70ch] text-[14px] text-ink-soft">
          Rata-rata harga eceran pasar tradisional per provinsi, diperbarui setiap hari dari
          PIHPS Bank Indonesia.
        </p>
      </header>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        {data.map((d) => {
          const rataNasional = rata(d.baris.map((b) => b.harga));
          return (
          <section key={d.kode} aria-labelledby={`harga-${d.kode}`} className="portal-data-panel border border-border bg-surface">
            <header className="flex items-baseline justify-between gap-3 border-b border-border px-4 py-3">
              <h2
                id={`harga-${d.kode}`}
                className="font-serif text-[19px] font-semibold text-ink-strong"
              >
                {d.nama}
              </h2>
              <p className="tabular text-[14px] font-semibold text-ink-soft">
                {d.baris.length ? rupiah(rataNasional) : "—"}
                <span className="ml-1 text-[11px] font-normal text-ink-faint">/kg</span>
              </p>
            </header>

            {d.tanggal && <p className="px-4 py-2 text-sm text-ink-soft">Data per {tanggalPanjang(d.tanggal)}</p>}

            {d.historis.length > 1 && (
              <div className="border-b border-rule px-4 py-3">
                <Sparkline titik={d.historis} label={d.nama} />
              </div>
            )}

            <div>
              <table className="w-full text-[13px]">
                <caption className="sr-only">Harga {d.nama} per provinsi</caption>
                <thead className="bg-raised text-ink-soft">
                  <tr><th scope="col" className="px-4 py-2 text-left">Provinsi</th><th scope="col" className="px-4 py-2 text-right">Harga per kg</th></tr>
                </thead>
                <tbody>
                  {d.baris.map((b) => {
                    const mahal = b.harga > rataNasional * 1.05;
                    const murah = b.harga < rataNasional * 0.95;
                    return (
                      <tr key={b.id} className="border-t border-rule">
                        <th scope="row" className="px-4 py-2 text-left font-medium text-ink-soft">
                          {b.wilayah}
                        </th>
                        <td
                          className={`tabular px-4 py-2 text-right font-semibold ${
                            mahal ? "text-danger" : murah ? "text-accent-ink" : "text-ink-strong"
                          }`}
                        >
                          {rupiah(b.harga)}
                        </td>
                      </tr>
                    );
                  })}
                  {d.baris.length === 0 && (
                    <tr>
                      <td colSpan={2} className="px-4 py-4 text-ink-faint">Belum ada data.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
          );
        })}
      </div>

      <p className="mt-6 max-w-[80ch] text-[12px] leading-relaxed text-ink-faint">
        Sumber: PIHPS Bank Indonesia melalui agregator terbuka harga-pangan.fly.dev. Warna merah
        menandai provinsi &gt;5% di atas rata-rata nasional, hijau &lt;5% di bawahnya.
      </p>
      <p className="mt-2 max-w-[80ch] text-[12px] leading-relaxed text-ink-faint">
        Rata-rata dihitung dari provinsi yang memiliki data pada tanggal tersebut.
      </p>
    </div>
  );
}
