#!/usr/bin/env bash
# Nightly backup of the database and recordings; keeps 14 days.
set -euo pipefail
D=/var/backups/meetscribe
STAMP=$(date +%F-%H%M)
sqlite3 /var/lib/meetscribe/meetings.db ".backup '$D/meetings-$STAMP.db'"
tar -czf "$D/uploads-$STAMP.tar.gz" -C /var/lib/meetscribe uploads
find "$D" -type f -mtime +14 -delete
