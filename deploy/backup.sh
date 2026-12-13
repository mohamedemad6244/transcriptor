#!/usr/bin/env bash
# Nightly backup of the database and recordings; keeps 14 days.
set -euo pipefail
umask 077
D=/var/backups/meetscribe
STAMP=$(date +%F-%H%M)
sqlite3 /var/lib/meetscribe/meetings.db ".backup '$D/meetings-$STAMP.db'"
tar -czf "$D/uploads-$STAMP.tar.gz" -C /var/lib/meetscribe uploads
cd /opt/meetscribe/backend
runuser -u meetscribe -- env MEETSCRIBE_ENV_FILE=/etc/meetscribe/meetscribe.env \
  .venv/bin/python -m app.services.media_backup < "$D/meetings-$STAMP.db" > "$D/objects-$STAMP.partial"
if [ -s "$D/objects-$STAMP.partial" ]; then
  mv "$D/objects-$STAMP.partial" "$D/objects-$STAMP.tar"
else
  unlink "$D/objects-$STAMP.partial"
fi
find "$D" -type f -mtime +14 -delete
