import { rupiah } from "@/lib/portal";

/** Grafik garis sederhana tanpa dependensi. Skala otomatis dari data. */
export function Sparkline({
  titik,
  label,
}: {
  titik: { tanggal: Date; nilai: number }[];
  label: string;
}) {
  if (titik.length < 2) return null;

  const lebar = 320;
  const tinggi = 72;
  const pad = 6;
  const nilai = titik.map((t) => t.nilai);
  const min = Math.min(...nilai);
  const max = Math.max(...nilai);
  const beda = Math.max(max - min, 1);

  const x = (i: number) => pad + (i * (lebar - pad * 2)) / (titik.length - 1);
  const y = (v: number) => pad + (tinggi - pad * 2) * (1 - (v - min) / beda);

  const garis = titik.map((t, i) => `${x(i)},${y(t.nilai)}`).join(" ");
  const area = `M ${x(0)},${tinggi - pad} L ${garis.replaceAll(" ", " L ")} L ${x(
    titik.length - 1
  )},${tinggi - pad} Z`;
  const akhir = titik[titik.length - 1];
  const awal = titik[0];

  return (
    <figure>
      <svg
        viewBox={`0 0 ${lebar} ${tinggi}`}
        role="img"
        aria-label={`${label}: ${rupiah(awal.nilai)} menjadi ${rupiah(akhir.nilai)}`}
        className="h-[72px] w-full text-accent"
      >
        <path d={area} fill="currentColor" opacity="0.09" />
        <polyline
          points={garis}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={x(titik.length - 1)} cy={y(akhir.nilai)} r="3" fill="currentColor" />
      </svg>
      <figcaption className="mt-1 flex justify-between text-[11.5px] text-ink-faint">
        <span>
          {awal.tanggal.getDate()}/{awal.tanggal.getMonth() + 1}
        </span>
        <span className="tabular font-medium text-ink-soft">
          {rupiah(awal.nilai)} → {rupiah(akhir.nilai)}
        </span>
        <span>
          {akhir.tanggal.getDate()}/{akhir.tanggal.getMonth() + 1}
        </span>
      </figcaption>
    </figure>
  );
}
