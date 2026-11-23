export default function Memuat() {
  return (
    <main id="konten" tabIndex={-1} className="w-full">
      <div className="well px-5 py-6 sm:px-7 sm:py-7" role="status" aria-live="polite">
        <h1 className="font-display text-[26px] font-semibold leading-tight tracking-tight text-ink-strong sm:text-[30px]">
          Memuat diskusi.
        </h1>
        <p className="mt-2 max-w-[46ch] text-[14px] leading-relaxed text-ink-soft">
          Daftar topik, pengumuman, dan jumlah balasan sedang diambil dari server.
        </p>
      </div>
    </main>
  );
}
