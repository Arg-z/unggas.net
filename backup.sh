#!/bin/sh
set -eu
umask 077
mkdir -p /home/ubuntu/unggas-portal/backups
docker exec unggas-portal-postgres pg_dump -U unggas_portal -d unggas_portal -Fc > /home/ubuntu/unggas-portal/backups/portal-$(date +%Y%m%d).dump
