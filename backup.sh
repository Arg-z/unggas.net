#!/bin/sh
# Backup harian unggas-portal: pg_dump format custom, disimpan di backups/.
# Dijalankan oleh systemd timer unggas-portal-backup.timer (02:00).
set -eu
umask 077
dir=/home/ubuntu/unggas-portal/backups
mkdir -p "$dir"
docker exec unggas-portal-postgres pg_dump -U unggas_portal -d unggas_portal -Fc > "$dir/portal-$(date +%Y%m%d).dump"
# Rotasi: simpan 14 dump harian terakhir, hapus sisanya.
ls -1t "$dir"/portal-*.dump 2>/dev/null | tail -n +15 | xargs -r rm -f --
