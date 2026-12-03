#!/bin/bash
# Smoke test unggas-portal.
# Memeriksa status kode rute langsung ke aplikasi (127.0.0.1:3020), header yang
# diterima klien lewat nginx, dan jumlah baris data. Jalankan dari root repo:
#   bash tests/routes.sh
set -u
B=http://127.0.0.1:3020
q() { sudo -n docker exec unggas-portal-postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "$1"' sh "$1"; }
A1=$(q "SELECT id||'/'||slug FROM articles WHERE visible AND content_kind='ringkasan' ORDER BY id DESC LIMIT 1")
A2=$(q "SELECT id||'/'||slug FROM articles WHERE visible AND content_kind='analisis_data' ORDER BY id DESC LIMIT 1")
G=$(node -e "const g=require('./guides.json');console.log(g[0].category+'/'+g[0].slug)")
echo "sample: rss=$A1 fred=$A2 guide=$G"
for p in / /harga /harga/telur "/harga/telur?daerah=Pekanbaru" /harga/riwayat /harga/internasional /harga/internasional/PPOULTUSDM \
  /berita /berita/pasar /berita/internasional /berita/indonesia /berita/tidakada /cari "/cari?q=ayam" \
  /panduan /panduan/broiler "/panduan/$G" /panduan/tidakada /tentang-data /tentang /kebijakan \
  /rss.xml /sitemap.xml /robots.txt /health /internal \
  "/berita/artikel/$A1" "/berita/artikel/${A1%%/*}/salah-slug" "/berita/artikel/$A2" "/berita/artikel/${A2%%/*}/salah-slug" \
  /berita/artikel/999999/x /berita/artikel/abc/x /assets/style.css /assets/content-v10.css /assets/font-0.woff2 "/harga/telur?pasar=tidakada"; do
  printf '%s\t%s\n' "$(curl -s -o /dev/null -w '%{http_code}' "$B$p")" "$p"
done
echo "--- redirect location (slug salah, artikel rss) ---"
curl -sI "$B/berita/artikel/${A1%%/*}/salah-slug" | grep -i '^location' || echo "(tidak ada redirect)"
echo "--- lewat nginx: status & header / ---"
curl -sk --resolve unggas.net:443:127.0.0.1 -o /dev/null -w 'status=%{http_code}\n' https://unggas.net/
curl -sk --resolve unggas.net:443:127.0.0.1 -D - -o /dev/null https://unggas.net/ \
  | grep -iE '^(content-security-policy|x-frame-options|strict-transport-security|x-content-type-options|referrer-policy|permissions-policy|cache-control|content-type):' | cut -c1-150
echo "--- html / ---"
H=$(curl -s "$B/")
for k in 'application/ld+json' 'content-v10.css' 'navigation-v1.css?v=2' 'style.css?v=' '<title>' 'class="skip"'; do printf '%s: %s\n' "$k" "$(printf '%s' "$H" | grep -oF "$k" | wc -l)"; done
echo "--- counts ---"
q "SELECT 'articles='||count(*)||' visible='||count(*) FILTER (WHERE visible) FROM articles"
q "SELECT 'prices='||count(*) FROM prices"
q "SELECT 'sync_logs='||count(*)||' last='||max(created_at)::timestamp(0) FROM sync_logs"
echo "--- service ---"; systemctl is-active unggas-portal
