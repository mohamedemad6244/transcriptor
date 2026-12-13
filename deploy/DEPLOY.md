# Deploying MeetScribe next to Langfuse (Ubuntu 24.04 + Caddy)

## Alternative for a dedicated Nginx host

Use [meetscribe.nginx](meetscribe.nginx) on a host where ports 80 and 443 are available. Skip Caddy installation and configuration on that host. Build the frontend with `VITE_API_URL=/api`, serve its dist directory at the configured path and bind one backend process on 127.0.0.1 port 8010. Replace every meet.example.com occurrence and provision the matching certificate and key before enabling the site. Set INTEGRATION_ORIGIN to the public HTTPS origin and register its /platform-callback.html URL with each provider. Install the file in the Nginx http context, run `sudo nginx -t` and reload only on success. Verify /calendar serves the SPA, /api/platforms requires authentication and the callback returns Cache-Control no-store. Keep MinIO private.

## Existing Caddy host

The server already runs Caddy on 80/443 and Langfuse in Docker. MeetScribe does not touch either:

| | MeetScribe |
|---|---|
| Code | `/opt/meetscribe` |
| Data (database + recordings) | `/var/lib/meetscribe` |
| Settings and keys | `/etc/meetscribe/meetscribe.env` |
| Backend | systemd `meetscribe`, `127.0.0.1:8010` (not open to the network) |
| Website | one new site block in Caddy |
| Backups | every night 02:30 to `/var/backups/meetscribe`, 14 days kept |

## 1. DNS

Point a subdomain (e.g. `meet.yourcompany.com`) at this server's public IP. Caddy fetches the
HTTPS certificate on its own once it resolves.

## 2. Get the code on the server

```bash
cd ~
git clone <your repo url> meetscribe
cd meetscribe
git checkout <branch>
```

## 3. Install (once)

```bash
sudo bash deploy/install.sh
```

It installs ffmpeg and Node 20, creates the `meetscribe` user and folders, writes
`/etc/meetscribe/meetscribe.env` with a random JWT secret and admin password (**printed once,
save it**), builds everything and starts the service.

Then add your keys:

```bash
sudo nano /etc/meetscribe/meetscribe.env     # OPENAI_API_KEY, LANGFUSE_*, ODOO_*
sudo systemctl restart meetscribe
```

Langfuse runs on the same machine, so `LANGFUSE_HOST=http://127.0.0.1:3000` is already set.
Create a project in Langfuse and paste its two keys.

## 4. Add the site to Caddy

```bash
sudo cp deploy/meetscribe.caddy /etc/caddy/meetscribe.caddy
sudo nano /etc/caddy/meetscribe.caddy        # replace meet.example.com with your subdomain
echo 'import /etc/caddy/meetscribe.caddy' | sudo tee -a /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

`validate` checks the whole file before anything changes, so the Langfuse site stays up if
there is a typo. If Caddy runs in Docker instead of systemd, tell me and the steps change.

Open `https://meet.yourcompany.com`, sign in as `admin` with the printed password, and change it.

## Updating later

```bash
cd ~/meetscribe
git pull
sudo bash deploy/update.sh
```

It takes a backup first, then restarts. Database columns are added automatically at startup.

## Moving your current meetings from the Windows machine (optional)

Copy `backend/app/database/meetings.db` and the `backend/app/uploads/` folder to the server, then:

```bash
sudo systemctl stop meetscribe
sudo cp meetings.db /var/lib/meetscribe/meetings.db
sudo cp -r uploads/. /var/lib/meetscribe/uploads/
sudo chown -R meetscribe:meetscribe /var/lib/meetscribe
sudo systemctl start meetscribe
```

## Checking on it

```bash
systemctl status meetscribe
journalctl -u meetscribe -f        # live log
curl http://127.0.0.1:8010/        # backend health
```

## Notes

- Keep **one** backend process. The transcription queue runs inside it; do not add `--workers`.
- Backups sit on the same disk. Copy `/var/backups/meetscribe` somewhere else as well.
- The nightly backup archives all recordings every time. With many hours of audio, switch to
  `rsync` to another machine instead.
