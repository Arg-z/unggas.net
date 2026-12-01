import type { MetadataRoute } from "next";
import { prisma } from "@/lib/db";
import { KATEGORI } from "@/lib/portal";

const BASE = "https://unggas.net";

// Berita berubah tiap hari; sitemap dibuat saat diminta, bukan dibekukan saat build.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const berita = await prisma.berita.findMany({
    select: { id: true, terbitPada: true },
    orderBy: { terbitPada: "desc" },
    take: 500,
  });

  const kategori = Object.values(KATEGORI).map((k) => ({
    url: `${BASE}/kategori/${k.slug}`,
    lastModified: new Date(),
    changeFrequency: "hourly" as const,
    priority: 0.8,
  }));

  return [
    {
      url: BASE,
      lastModified: berita[0]?.terbitPada ?? new Date(),
      changeFrequency: "hourly",
      priority: 1,
    },
    {
      url: `${BASE}/berita`,
      lastModified: berita[0]?.terbitPada ?? new Date(),
      changeFrequency: "hourly",
      priority: 0.8,
    },
    {
      url: `${BASE}/harga`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    ...kategori,
    {
      url: `${BASE}/tentang`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${BASE}/privasi`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${BASE}/ketentuan`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.3,
    },
    ...berita.map((b) => ({
      url: `${BASE}/berita/${b.id}`,
      lastModified: b.terbitPada,
      changeFrequency: "daily" as const,
      priority: 0.6,
    })),
  ];
}
