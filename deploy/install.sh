#!/usr/bin/env bash
# First install. Run from the repo root on the server: sudo bash deploy/install.sh
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"

apt-get update
apt-get install -y ffmpeg python3-venv rsync sqlite3 curl
if ! command -v node >/dev/null || [ "$(node -v | cut -c2- | cut -d. -f1)" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi

id meetscribe >/dev/null 2>&1 || useradd --system --home /opt/meetscribe --shell /usr/sbin/nologin meetscribe
mkdir -p /opt/meetscribe /var/lib/meetscribe/uploads /var/backups/meetscribe /etc/meetscribe

if [ ! -f /etc/meetscribe/meetscribe.env ]; then
  cp "$SRC/deploy/meetscribe.env.example" /etc/meetscribe/meetscribe.env
  sed -i "0,/__RANDOM__/s//$(openssl rand -hex 32)/" /etc/meetscribe/meetscribe.env
  PW="$(openssl rand -base64 12 | tr -d '/+=')"
  sed -i "s/__RANDOM__/$PW/" /etc/meetscribe/meetscribe.env
  echo ">>> admin password: $PW  (change it after the first sign-in)"
fi
chown root:meetscribe /etc/meetscribe/meetscribe.env
chmod 640 /etc/meetscribe/meetscribe.env

cp "$SRC/deploy/meetscribe.service" /etc/systemd/system/meetscribe.service
systemctl daemon-reload
systemctl enable meetscribe

bash "$SRC/deploy/update.sh"

cp "$SRC/deploy/backup.sh" /usr/local/bin/meetscribe-backup
chmod +x /usr/local/bin/meetscribe-backup
echo "30 2 * * * root /usr/local/bin/meetscribe-backup" > /etc/cron.d/meetscribe-backup

echo
echo "Next: put your OpenAI key in /etc/meetscribe/meetscribe.env, then"
echo "  sudo systemctl restart meetscribe"
echo "and add deploy/meetscribe.caddy to Caddy (see deploy/DEPLOY.md)."
