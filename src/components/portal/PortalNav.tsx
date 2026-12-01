"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEM = [
  { href: "/", label: "Beranda" },
  { href: "/berita", label: "Berita" },
  { href: "/harga", label: "Harga Pasar" },
  { href: "/kategori/wabah", label: "Wabah" },
  { href: "/kategori/pakan", label: "Pakan" },
  { href: "/kategori/kebijakan", label: "Kebijakan" },
  { href: "/kategori/industri", label: "Industri" },
];

export function PortalNav() {
  const path = usePathname();

  return (
    <nav
      aria-label="Navigasi utama"
      className="portal-nav flex flex-wrap gap-x-1"
    >
      {ITEM.map((it) => {
        const aktif = it.href === "/" ? path === "/" : path === it.href || path.startsWith(it.href + "/");
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={aktif ? "page" : undefined}
            className={`relative inline-flex h-11 shrink-0 items-center px-2.5 text-[13px] font-semibold transition-colors sm:px-3 ${
              aktif ? "text-ink-strong" : "text-ink-soft hover:text-ink-strong"
            }`}
          >
            {it.label}
            <span
              aria-hidden
              className={`absolute inset-x-3 bottom-0 h-[2px] rounded-full first:left-0 ${
                aktif ? "bg-accent" : "bg-transparent"
              }`}
            />
          </Link>
        );
      })}
    </nav>
  );
}
