/** Utilitas bersama portal berita unggas.net. */

export const KATEGORI = {
  HARGA: { nama: "Harga", slug: "harga" },
  WABAH: { nama: "Wabah", slug: "wabah" },
  PAKAN: { nama: "Pakan", slug: "pakan" },
  KEBIJAKAN: { nama: "Kebijakan", slug: "kebijakan" },
  INDUSTRI: { nama: "Industri", slug: "industri" },
} as const;

export type NamaKategori = keyof typeof KATEGORI;

export function labelKategori(k: string): string {
  return (KATEGORI as Record<string, { nama: string }>)[k]?.nama ?? "Industri";
}

export function slugKategori(k: string): string {
  return (KATEGORI as Record<string, { slug: string }>)[k]?.slug ?? "industri";
}

export function kategoriDariSlug(slug: string): NamaKategori | null {
  for (const [k, v] of Object.entries(KATEGORI)) {
    if (v.slug === slug) return k as NamaKategori;
  }
  return null;
}

export function rupiah(n: number): string {
  return "Rp " + n.toLocaleString("id-ID");
}

const BULAN = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];
const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

/** "Senin, 1 Desember 2026" untuk kepala halaman. */
export function tanggalPanjang(d: Date): string {
  const hari = HARI[d.getDay()];
  const bulan = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
  ][d.getMonth()];
  return `${hari}, ${d.getDate()} ${bulan} ${d.getFullYear()}`;
}

/** Waktu terbit ringkas: "14.05" (hari ini), "Kemarin", atau "28 Nov". */
export function waktuBerita(d: Date): string {
  const sekarang = new Date();
  const samaHari =
    d.getDate() === sekarang.getDate() &&
    d.getMonth() === sekarang.getMonth() &&
    d.getFullYear() === sekarang.getFullYear();
  if (samaHari) {
    return `${String(d.getHours()).padStart(2, "0")}.${String(d.getMinutes()).padStart(2, "0")}`;
  }
  const kemarin = new Date(sekarang);
  kemarin.setDate(kemarin.getDate() - 1);
  if (
    d.getDate() === kemarin.getDate() &&
    d.getMonth() === kemarin.getMonth() &&
    d.getFullYear() === kemarin.getFullYear()
  ) {
    return "Kemarin";
  }
  return `${d.getDate()} ${BULAN[d.getMonth()]}`;
}

export function waktuLengkap(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}.${String(d.getMinutes()).padStart(2, "0")} WIB`;
}

/** Tanggal ringkas untuk data harian: "1 Des". */
export function tanggalSingkat(d: Date): string {
  return `${d.getDate()} ${BULAN[d.getMonth()]}`;
}

/** Rata-rata bulat dari daftar angka; 0 bila kosong. */
export function rata(xs: number[]): number {
  if (!xs.length) return 0;
  return Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
}

const KATA_PENGHUBUNG = new Set(["di", "ke", "dan", "yang", "dari", "pada", "hingga"]);

function ciriJudul(judul: string) {
  const teks = judul
    .normalize("NFKC")
    .toLocaleLowerCase("id-ID")
    .replace(/\s+[-\u2013\u2014]\s+[^-\u2013\u2014]+$/, "")
    .replace(/\brp\s*(?=\d)/g, "rp ")
    .replace(/(\d)[.,](?=\d{3}(?:\D|$))/g, "$1");
  const kata = new Set((teks.match(/[\p{L}\p{N}]+/gu) ?? []).filter((k) => !KATA_PENGHUBUNG.has(k)));
  const angka = [...kata].filter((k) => /^\d+$/.test(k)).sort().join(" ");
  return { kata, angka };
}

export function beritaTanpaPengulangan<T extends { judul: string }>(
  calon: T[],
  batas: number,
  sudahTampil: readonly T[] = [],
): T[] {
  const ciriTerpilih = sudahTampil.map(({ judul }) => ciriJudul(judul));
  const hasil: T[] = [];

  for (const berita of calon) {
    if (hasil.length >= batas) break;
    const kini = ciriJudul(berita.judul);
    const berulang = ciriTerpilih.some((lain) => {
      if (kini.angka !== lain.angka) return false;
      const ukuran = Math.max(kini.kata.size, lain.kata.size);
      const sama = [...kini.kata].filter((kata) => lain.kata.has(kata)).length;
      return ukuran > 0 && (sama === ukuran || (sama >= 5 && sama / ukuran >= 0.8));
    });
    if (berulang) continue;

    hasil.push(berita);
    ciriTerpilih.push(kini);
  }

  return hasil;
}
