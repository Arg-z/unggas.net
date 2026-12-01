import Image from "next/image";
import Link from "next/link";

/** Merek produk: kepala ayam di kotak hijau, aset yang sama dengan favicon.
 *  Klik logo membawa ke beranda portal. */
export function Wordmark({ ukuran = "biasa" }: { ukuran?: "biasa" | "besar" }) {
  const besar = ukuran === "besar";
  return (
    <Link
      href="/"
      aria-label="unggas.net, beranda"
      className="inline-flex min-h-11 items-center gap-2.5"
    >
      <Image
        src="/ayam.png"
        alt=""
        width={besar ? 38 : 32}
        height={besar ? 38 : 32}
        unoptimized
        loading="eager"
        className={`${besar ? "h-[38px] w-[38px] rounded-[10px]" : "h-8 w-8 rounded-[8px]"} shrink-0`}
      />
      <span
        className={`${besar ? "text-[clamp(30px,4.1vw,54px)]" : "text-[18.5px]"} font-display font-bold leading-none tracking-[-0.055em] text-ink-strong`}
      >
        unggas<span className="text-ink-faint">.net</span>
      </span>
    </Link>
  );
}
