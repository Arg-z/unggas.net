#!/bin/sh
# Backup harian unggas-portal: pg_dump format custom, disimpan di backups/.
# Dijalankan oleh systemd timer unggas-portal-backup.timer (02:00).
set -eu
umask 077
dir=/home/ubuntu/unggas-portal/backups
mkdir -p "$dir"
exec 9>"$dir/.backup.lock"
flock -n 9
temporary=$(mktemp "$dir/.portal-XXXXXX.tmp")
trap 'rm -f -- "$temporary"' EXIT
trap 'exit 1' HUP INT TERM
docker exec unggas-portal-postgres pg_dump -U unggas_portal -d unggas_portal -Fc > "$temporary"
test -s "$temporary"
mv -f -- "$temporary" "$dir/portal-$(date +%Y%m%d).dump"
# Rotasi: simpan 14 dump harian terakhir, hapus sisanya.
ls -1t "$dir"/portal-*.dump 2>/dev/null | tail -n +15 | xargs -r rm -f --
