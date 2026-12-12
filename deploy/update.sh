#!/usr/bin/env bash
# Deploy the current code. Run from the repo root: sudo bash deploy/update.sh
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"

mkdir -p /opt/meetscribe/backend
rsync -a --delete \
  --exclude '.venv' --exclude '__pycache__' --exclude '.env' \
  --exclude 'app/uploads' --exclude 'app/database/*.db' --exclude 'app/database/backups' \
  "$SRC/backend/" /opt/meetscribe/backend/

cd /opt/meetscribe/backend
[ -d .venv ] || python3 -m venv .venv
.venv/bin/pip install -q --upgrade pip
.venv/bin/pip install -q -r app/requirements.txt

cd "$SRC/frontend"
npm ci
VITE_API_URL=/api npm run build
mkdir -p /opt/meetscribe/frontend/dist
rsync -a --delete dist/ /opt/meetscribe/frontend/dist/

chown -R meetscribe:meetscribe /opt/meetscribe /var/lib/meetscribe
# The build ran as root: give the source folder back to the person who ran sudo,
# so they can delete or replace it later without sudo.
[ -n "${SUDO_USER:-}" ] && chown -R "$SUDO_USER": "$SRC" || true
[ -x /usr/local/bin/meetscribe-backup ] && /usr/local/bin/meetscribe-backup || true
systemctl restart meetscribe
sleep 3
curl -fsS http://127.0.0.1:8010/ && echo && echo "MeetScribe is running."
