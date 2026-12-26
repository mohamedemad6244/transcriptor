# MeetScribe | Recording imports without a bot

> **Update (December 2026):** recording imports from Google Meet, Microsoft Teams and Zoom were removed. Only the personal Google and Outlook calendar connections remain. The recording and Zoom parts below are kept for history only.

Open **New meeting → Cloud import**. Select Google Meet, Zoom Cloud, Teams, Google Calendar or Outlook Calendar. Each connection belongs to the signed-in user in the current workspace. Calendar connections are separate and optional. No feature in this release joins a call or starts a platform recording.

## What the connectors read

| Source | Authorization and scope | Current limits |
| --- | --- | --- |
| Google Meet | Google web OAuth client. Enable Drive API and request [drive.meet.readonly](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list). | Lists MP4 files accessible under the Meet-specific Drive scope. Use a dedicated OAuth project and avoid broader Drive grants. No conference metadata or transcript import. |
| Zoom | User-managed Zoom OAuth app. Enable [cloud_recording:read:list_user_recordings](https://developers.zoom.us/docs/api/meetings/) and authorize recording download. | Last 30 calendar days of completed cloud recordings. Prefers M4A over MP4 for identical segment start times. |
| Teams | Entra web client with delegated Microsoft Graph Files.Read and offline_access. | Reads MP4 files in the signed-in user's [OneDrive Recordings folder](https://learn.microsoft.com/en-us/MicrosoftTeams/tmr-meeting-recording-change). Any other MP4 in that folder also qualifies. Channel recordings in SharePoint, localized folder names and recordings in another organizer's drive are outside this version. |
| Google Calendar | Enable Calendar API on the Google client and grant calendar.events.owned.readonly. | Primary calendar, next 30 days on request. |
| Outlook Calendar | Graph Calendars.Read and offline_access. | Default calendar, next 30 days on request. |

Provider licenses, consent policies and account eligibility still apply. Microsoft Files.Read is broader than the folder the application queries. Use a dedicated account for initial validation. Confirm the resulting project and department visibility before importing sensitive meetings. Data in the recording is sent through the existing transcription pipeline, which can incur external AI charges.

## Server setup

1. Back up the database, uploads and configuration first. Install backend/app/requirements.txt into the backend virtual environment. Start a single Uvicorn process. Additive schema changes run on startup. Parallel processes require distributed coordination before enabling automatic imports.
2. Copy only the missing settings from backend/app/.env.example into backend/app/.env or the protected service environment. Never overwrite existing secrets. Generate INTEGRATION_KEY once with the backend Python command below. Keep a secure copy separate from database backups. Changing the key makes existing connections unreadable.
3. Set INTEGRATION_ORIGIN to the exact browser origin. Register the same web callback in each provider app. Use http://localhost:3000/platform-callback.html for local development where allowed or https://YOUR-HOST/platform-callback.html for production. The callback is served by the frontend at the root. Exclude query strings from access logs. Use the same host in both tabs. Keep the original tab open through consent. Disable caching and third-party analytics on the callback.
4. As the main workspace administrator, open **Settings → Integrations**, copy the registered redirect URI and select **Configure** for the desired app. Both fields are encrypted on save. The page reports configuration status only. Use **Test storage** to write, read and remove a random temporary object on the active backend. Application credentials cannot be replaced through the page while accounts are connected. Alternatively set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET, or ZOOM_CLIENT_ID and ZOOM_CLIENT_SECRET on the server. Saved overrides take precedence until you choose **Use server defaults**. Do not put these in the Vite environment. Google may require restricted scope verification. Configure the Microsoft app for accounts supported by the common endpoint.
5. Restart the backend, open Cloud import, click Connect account and Continue to authorization. Return to the original window. Check that another user cannot see this connection. Disconnect removes local credentials and stops polling. Revoke the provider grant separately to terminate upstream access.

~~~powershell
cd backend
.\.venv\Scripts\python.exe -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
~~~

## Private local MinIO

Existing private S3-compatible deployments can skip container creation. For the bundled configuration, install Docker with Linux containers and obtain a valid [AIStor license](https://docs.min.io/aistor/installation/container/install/). Save it as deploy/minio.license. Create the ignored deploy/minio.env with unique MINIO_ROOT_USER and MINIO_ROOT_PASSWORD values. Pin MINIO_IMAGE to a reviewed version or digest in production. From the repository root run

~~~sh
docker compose --env-file deploy/minio.env -f deploy/minio.compose.yml up -d
~~~

Use http://127.0.0.1:9001 to create the private meetscribe bucket. Create a dedicated service key restricted to the bucket's workspaces/ prefix with read, write, delete and multipart upload permissions. Do not give MeetScribe root credentials. Both ports bind to loopback. Use HTTPS and network access controls if storage is on another host.

~~~dotenv
MEDIA_STORAGE=s3
S3_ENDPOINT=http://127.0.0.1:9000
S3_BUCKET=meetscribe
S3_REGION=us-east-1
S3_ACCESS_KEY=REPLACE_WITH_SERVICE_KEY
S3_SECRET_KEY=REPLACE_WITH_SERVICE_SECRET
IMPORT_MAX_BYTES=2147483648
~~~

Restart the backend. Verify **Storage · MinIO / S3** and test a short non-sensitive recording before enabling automatic imports. Check the object exists, playback seeks, transcription completes and deleting a test meeting removes its object. Old filesystem recordings remain readable. Switching MEDIA_STORAGE back to filesystem changes future writes only. Retain S3 settings and bucket access to read previous imports. Keep the same bucket name and endpoint unless you migrate the data. No existing files are moved automatically.

## Operations

- Open **My calendar** at `/calendar` to connect Google Calendar and Outlook individually. Keep the original tab open until authorization finishes. Day, week and month use the browser time zone. The 30-day lists above refer to the Cloud import picker. Search filters the chosen period. Matching invitations are merged for display. Join opens the provider.
- Each connection caches one encrypted agenda window. Ordinary reads reuse it for 15 minutes. Refresh permits a new request after one minute. A temporary outage can display a labeled snapshot of the same window for up to 24 hours. Disconnect removes that connection's snapshot.
- **Cloud import** queues a recording in the database. Once accepted, the dialog can close. Use **My calendar → Recording imports** to check progress and retry failures. A single worker downloads files, retries transient failures up to three total attempts and queues transcription. Optional AI insights generate a summary and requirements after transcription and can add costs. A completed import remains marked after local meeting deletion to prevent automatic recreation.
- Automatic import is opt-in per recording source. It saves the selected destination and processing settings. Disable and re-enable to change them. It polls about every 15 minutes while the backend runs, starting from activation using provider creation or recording-start times. Leave it off if unrelated recordings could be present. Disabling cannot undo a completed upload.
- The import limit defaults to 2 GiB per cloud file. Each listing has a 25-page safety limit. Keep local temporary space for downloads, FFmpeg processing and backups. Calendar views refresh when opened or refreshed manually. No webhooks or permanent calendar cache are required.
- On Ubuntu installations, update /usr/local/bin/meetscribe-backup from deploy/backup.sh. Keep the SQLite snapshot, uploads archive and matching objects archive together. The export reads S3 objects referenced by the snapshot and verifies SHA-256. Allow temporary space for the full object archive. Copy backups to independent protected storage. Restore into an isolated instance by restoring SQLite, extracting uploads and uploading the archived workspaces/ directory under the same keys into a private bucket. Check playback and hashes before switching traffic. Keep polling disabled during restore tests.
- To migrate existing files, back up storage and the database, stop writers, configure the destination bucket and run `python -m app.services.migrate_media --workspace 1` from backend with the correct workspace ID. Review eligibility before repeating with `--apply`. The command verifies each download before committing that row and preserves source files. Inspect any existing destination object before retrying a failed transfer.
- From backend install `python -m pip install -r requirements-dev.txt` and run `python -m pytest app/test` with FFmpeg available. From frontend run `npm test`, `npm run lint` and `npm run build`. Temporary SQLite, simulated providers, Moto and local HTTP storage tests cannot verify live consent, provider licenses or production MinIO access.
