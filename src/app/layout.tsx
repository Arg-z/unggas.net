import type { Metadata, Viewport } from "next";
import Link from "next/link";
import Image from "next/image";
import { Bricolage_Grotesque, Source_Sans_3 } from "next/font/google";
import "./globals.css";
import { Wordmark } from "@/components/Wordmark";
import { PortalNav } from "@/components/portal/PortalNav";
import { MetaTema, SkripTema, TombolTema } from "@/components/Tema";
import { tanggalPanjang } from "@/lib/portal";

const judul = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-judul-portal",
  display: "swap",
});
const isi = Source_Sans_3({
  subsets: ["latin"],
  variable: "--font-isi-portal",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "unggas.net — Portal Perunggasan Indonesia",
    template: "%s — unggas.net",
  },
  description:
    "Kabar perunggasan Indonesia: harga telur dan ayam harian, wabah, pakan, kebijakan, dan industri.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfaf7" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1210" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const hariIni = tanggalPanjang(new Date());

  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`h-full antialiased ${judul.variable} ${isi.variable}`}
    >
      <body className="min-h-full bg-ground font-body text-ink">
        <SkripTema />
        <MetaTema />
        <a href="#konten" className="lewati-nav">
          Langsung ke konten
        </a>

        <header className="portal-masthead">
          <div className="mx-auto w-full max-w-[1320px] px-4 md:px-6">
            <div className="masthead-row">
              <div className="masthead-brand">
                <Wordmark ukuran="besar" />
                <p>Berita perunggasan Indonesia</p>
              </div>
              <div className="masthead-tools">
                <time dateTime={new Date().toISOString()}>{hariIni}</time>
                <Link href="/berita#cari" className="masthead-search">Cari berita</Link>
                <TombolTema />
              </div>
            </div>

            <div className="border-t border-border">
              <PortalNav />
            </div>
          </div>
        </header>

        <main
          id="konten"
          tabIndex={-1}
          className="portal-main mx-auto w-full max-w-[1320px] px-4 pb-16 pt-6 md:px-6"
        >
          {children}
        </main>

        <footer className="portal-footer bg-surface">
          <div className="mx-auto grid w-full max-w-[1320px] gap-8 px-4 py-10 md:grid-cols-[1.4fr_1fr_1fr_1fr] md:px-6">
            <div>
              <div className="flex items-center gap-2.5">
                <Image
                  src="/ayam.png"
                  alt=""
                  width={30}
                  height={30}
                  unoptimized
                  className="h-[30px] w-[30px] rounded-[7px]"
                />
                <span className="font-display text-[17px] font-semibold tracking-tight text-ink-strong">
                  unggas<span className="text-ink-faint">.net</span>
                </span>
              </div>
              <p className="mt-3 max-w-[38ch] text-[12.5px] leading-relaxed text-ink-faint">
                Berita dikumpulkan dari sumber publik. Hak cipta setiap artikel milik penerbit
                aslinya — unggas.net hanya menautkan.
              </p>
              <a
                href="mailto:halo@unggas.net"
                className="mt-3 inline-block text-[12.5px] font-medium text-ink-soft hover:text-accent-ink"
              >
                halo@unggas.net
              </a>
            </div>

            <FooterKolom
              judul="Kategori"
              tautan={[
                ["/kategori/harga", "Harga"],
                ["/kategori/wabah", "Wabah"],
                ["/kategori/pakan", "Pakan"],
                ["/kategori/kebijakan", "Kebijakan"],
                ["/kategori/industri", "Industri"],
              ]}
            />
            <FooterKolom
              judul="Portal"
              tautan={[
                ["/", "Beranda"],
                ["/berita", "Semua berita"],
                ["/harga", "Harga pasar"],
              ]}
            />
            <FooterKolom
              judul="Informasi"
              tautan={[
                ["/tentang", "Tentang"],
                ["/privasi", "Privasi"],
                ["/ketentuan", "Ketentuan"],
              ]}
            />
          </div>
          <div className="border-t border-rule">
            <div className="mx-auto flex w-full max-w-[1320px] flex-wrap items-center justify-between gap-2 px-4 py-4 text-[11.5px] text-ink-faint md:px-6">
              <p>© {new Date().getFullYear()} unggas.net — portal perunggasan Indonesia.</p>
              <p>
                Foto arsip: <a className="underline" href="https://commons.wikimedia.org/wiki/File:Peternakan_Ayam.jpg">Muhammad Iqbal</a>
                {" / "}<a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>
              </p>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}

function FooterKolom({
  judul,
  tautan,
}: {
  judul: string;
  tautan: [string, string][];
}) {
  return (
    <nav aria-label={judul}>
      <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-ink-strong">{judul}</p>
      <ul className="mt-3 space-y-2">
        {tautan.map(([href, label]) => (
          <li key={href}>
            <Link
              href={href}
              className="text-[13px] text-ink-soft transition-colors hover:text-accent-ink"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
