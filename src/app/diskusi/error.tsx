"use client";

import Link from "next/link";

export default function Gagal({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <main id="konten" tabIndex={-1} className="w-full">
      <div className="well px-5 py-6 sm:px-7 sm:py-7" role="alert">
        <h1 className="font-display text-[26px] font-semibold leading-tight tracking-tight text-ink-strong sm:text-[30px]">
          Daftar diskusi belum bisa dimuat.
        </h1>
        <p className="mt-2 max-w-[46ch] text-[14px] leading-relaxed text-ink-soft">
          Ada kendala saat menyiapkan halaman ini. Muat ulang daftar diskusi, atau buka lagi nanti.
        </p>
        {error.digest && (
          <p className="mt-3 text-[12px] text-ink-faint">
            Kode kendala: <span className="tabular">{error.digest}</span>
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => retry()} className="btn btn-primary">
            Coba lagi
          </button>
          <Link href="/" className="btn btn-outline">
            Ke halaman utama
          </Link>
        </div>
      </div>
    </main>
  );
}
