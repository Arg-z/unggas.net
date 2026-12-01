"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Segarkan data di latar setiap dua menit saat tab terlihat. */
export function AutoSegarkan({ diperbarui }: { diperbarui: string }) {
  const router = useRouter();

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 120_000);
    return () => window.clearInterval(timer);
  }, [router]);

  return (
    <span className="inline-flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.1em] text-ink-faint">
      <span>
        Diperbarui <span className="font-normal normal-case tracking-normal">· {diperbarui}</span>
      </span>
    </span>
  );
}
