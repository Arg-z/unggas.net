// scripts/ingest.mjs — agregasi berita perunggasan (RSS) + harga pangan harian.
// Dijalankan cron tiap 10 menit di server. Tanpa dependensi tambahan.
import { PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// Prisma Client tidak memuat .env di luar Next.js — muat manual.
const akar = join(dirname(fileURLToPath(import.meta.url)), "..");
for (const baris of readFileSync(join(akar, ".env"), "utf8").split("\n")) {
  const cocok = baris.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (!cocok) continue;
  let nilai = cocok[2].trim();
  if (
    (nilai.startsWith('"') && nilai.endsWith('"')) ||
    (nilai.startsWith("'") && nilai.endsWith("'"))
  ) {
    nilai = nilai.slice(1, -1);
  }
  if (!(cocok[1] in process.env)) process.env[cocok[1]] = nilai;
}

const prisma = new PrismaClient();

const UA = "Mozilla/5.0 (compatible; unggas.net/1.0; +https://unggas.net)";
const QUERY = [
  { q: "perunggasan", kat: "INDUSTRI" },
  { q: "harga telur ayam", kat: "HARGA" },
  { q: "harga ayam ras", kat: "HARGA" },
  { q: "pakan ternak ayam", kat: "PAKAN" },
  { q: "flu burung unggas", kat: "WABAH" },
  { q: "wabah unggas", kat: "WABAH" },
  { q: "ayam petelur", kat: "INDUSTRI" },
  { q: "ayam pedaging", kat: "INDUSTRI" },
  { q: "puyuh telur", kat: "INDUSTRI" },
  { q: "kebijakan unggas", kat: "KEBIJAKAN" },
  { q: "kementan unggas", kat: "KEBIJAKAN" },
  { q: "bebek itik peternakan", kat: "INDUSTRI" },
];

const RELEVAN =
  /ayam|unggas|telur|puyuh|bebek|itik|pakan|peternak|perunggasan|flu burung|h5n1|h9n2|avian influenza|broiler|layer|kandang|doc\b/i;

function tanggalRSS(s) {
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

/** Kunci pembanding judul: huruf kecil, hanya alfanumerik. */
function kunci(t) {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function entitas(s) {
  return s
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

function tag(blok, nama) {
  const m = blok.match(new RegExp(`<${nama}[^>]*>([\\s\\S]*?)</${nama}>`, "i"));
  return m ? entitas(m[1]).trim() : "";
}

function parseItems(xml) {
  const items = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map((m) => m[1]);
  if (items.length) return items;
  return [...xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi)].map((m) => m[1]);
}

function bersihkanHTML(s) {
  return s
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function ambil(url) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": UA,
      Accept: "application/rss+xml, application/xml, text/xml, */*",
    },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function beritaGoogle() {
  const total = { baru: 0, duplikat: 0, gagal: 0 };
  const dilihat = new Set();

  for (const { q, kat } of QUERY) {
    try {
      const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=id&gl=ID&ceid=ID:id`;
      const xml = await ambil(url);
      const baris = [];

      for (const blok of parseItems(xml)) {
        const judul = tag(blok, "title").replace(/\s+/g, " ").trim();
        const desk = tag(blok, "description");
        let link = tag(blok, "link");
        if (!link) {
          const m = blok.match(/<link[^>]*href="([^"]+)"/i);
          if (m) link = m[1];
        }
        if (!judul || !link) continue;
        if (!RELEVAN.test(judul + " " + desk)) continue;

        let sumber = tag(blok, "source");
        if (sumber.includes("<a")) sumber = bersihkanHTML(sumber);
        if (!sumber) {
          const pisah = judul.split(" - ");
          sumber = pisah.length > 1 ? pisah.pop().trim() : "Google News";
        }

        // Buang prefix rubrik yang tidak informatif dan akhiran sumber.
        const judulBersih =
          judul
            .replace(/^(berita\s+video|video|foto)\s*-\s*/i, "")
            .replace(/\s+-\s+[^-]{2,40}$/, "")
            .trim() || judul;
        // Dedupe lintas-query memakai judul+media: tautan Google News berbeda
        // untuk artikel yang sama di dua feed.
        const hash = createHash("sha256")
          .update(kunci(judulBersih) + "|" + sumber.toLowerCase())
          .digest("hex");
        if (dilihat.has(hash)) {
          total.duplikat++;
          continue;
        }
        dilihat.add(hash);

        const deskBersih = bersihkanHTML(desk)
          .replace(/^(berita\s+video|video|foto)\s*-\s*/i, "")
          .slice(0, 320);
        const ulangJudul =
          deskBersih &&
          (kunci(deskBersih).startsWith(kunci(judulBersih)) ||
            kunci(judulBersih).startsWith(kunci(deskBersih)));
        baris.push({
          hash,
          judul: judulBersih.slice(0, 295),
          ringkasan: ulangJudul ? null : deskBersih || null,
          url: link,
          sumber: (sumber || "Google News").slice(0, 115),
          kategori: kat,
          terbitPada: tanggalRSS(tag(blok, "pubDate") || tag(blok, "published") || tag(blok, "updated")),
        });
      }

      if (baris.length) {
        const hasil = await prisma.berita.createMany({ data: baris, skipDuplicates: true });
        total.baru += hasil.count;
        total.duplikat += baris.length - hasil.count;
      }
      // sopan ke Google News: jeda antar-query
      await new Promise((r) => setTimeout(r, 500));
    } catch (e) {
      total.gagal++;
      console.error(`[berita] gagal "${q}": ${e.message}`);
    }
  }
  return total;
}

async function harga() {
  const COM = [
    { id: "com_10", nama: "TELUR" },
    { id: "com_7", nama: "DAGING_AYAM" },
  ];
  let jumlah = 0;

  for (const { id, nama } of COM) {
    try {
      const res = await fetch(`https://harga-pangan.fly.dev/harga/terbaru?komoditas=${id}`, {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const tanggal = new Date(`${json.tanggal || new Date().toISOString().slice(0, 10)}T00:00:00Z`);
      const baris = [];
      for (const d of json.data || []) {
        for (const h of d.harga || []) {
          const wilayah = h.wilayah?.nama;
          const nilai = Number(h.harga);
          if (!wilayah || !Number.isFinite(nilai) || nilai <= 0) continue;
          baris.push({ komoditas: nama, wilayah, harga: Math.round(nilai), tanggal });
        }
      }
      if (baris.length) {
        const hasil = await prisma.hargaPangan.createMany({ data: baris, skipDuplicates: true });
        jumlah += hasil.count;
      }
      console.log(`[harga] ${nama}: ${baris.length} baris, tanggal ${json.tanggal}`);
    } catch (e) {
      console.error(`[harga] gagal ${nama}: ${e.message}`);
    }
  }
  return jumlah;
}

async function prune() {
  const batas = new Date(Date.now() - 45 * 24 * 3600 * 1000);
  const hapus = await prisma.berita.deleteMany({ where: { terbitPada: { lt: batas } } });
  if (hapus.count) console.log(`[prune] ${hapus.count} berita lama dihapus`);
}

try {
  const [b, h] = await Promise.all([beritaGoogle(), harga()]);
  await prune();
  console.log(
    `[selesai] berita baru ${b.baru}, duplikat ${b.duplikat}, gagal ${b.gagal}; harga ${h} baris`
  );
} catch (e) {
  console.error("[fatal]", e);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
