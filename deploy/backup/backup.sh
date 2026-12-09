#!/bin/sh
# Kunlik baza zaxirasi: pg_dump (custom format) -> /backups, BACKUP_KEEP_DAYS kundan eskisi o'chiriladi.
# Tiklash: deploy/README.md -> "Zaxiradan tiklash".
set -eu
# Zaxirada shaxsiy ma'lumot bor — fayllarni faqat egasi o'qiy oladi
umask 077
KEEP="${BACKUP_KEEP_DAYS:-14}"
INTERVAL="${BACKUP_INTERVAL_SECONDS:-86400}"
mkdir -p /backups
while true; do
  FILE="/backups/uycrm-$(date +%Y%m%d-%H%M%S).dump"
  if pg_dump --format=custom --no-owner --file="$FILE.tmp" "$DATABASE_URL"; then
    mv "$FILE.tmp" "$FILE"
    echo "zaxira tayyor: $FILE ($(du -h "$FILE" | cut -f1))"
  else
    rm -f "$FILE.tmp"
    echo "XATO: zaxira olinmadi" >&2
  fi
  find /backups -name 'uycrm-*.dump' -mtime +"$KEEP" -delete
  sleep "$INTERVAL"
done
