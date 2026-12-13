# MeetScribe | Personal calendars and online meetings

**Final technical implementation plan • December 2026 • Proposed architecture**

For implemented paths, scopes and limitations use the [current setup guide](NO_BOT_SETUP.md). The single-process implementation uses an OAuth relay, per-user encrypted agenda snapshots, queued recording imports, opt-in polling and optional AI insights. Distributed workers and provider webhooks remain architecture proposals.

Every user connects their own calendar. A workspace administrator configures the application credentials once per deployment. That role grants no access to another person's schedule. Existing upload and microphone recording remain available without a calendar.

## Current delivery decision — platform imports and local MinIO first

This section supersedes the calendar-first delivery order below. Manual browser capture stays available. Prioritize importing authorized recordings through official platform APIs into private, self-hosted S3-compatible storage. A meeting URL alone cannot retrieve a recording. This path requires the platform to produce an accessible file and does not send a bot or record directly into MinIO.

1. **Storage pilot.** Test a private MinIO AIStor deployment with an eligible license, persistent volume, capacity alerts, restricted service credentials and a separate backup target. Keep the endpoint private. Do not depend on the archived MinIO community server repository. Validate the license, renewal and availability requirements before production.
2. **Storage adapter.** Introduce filesystem and S3 implementations for streaming writes, range reads, temporary local materialization and scoped deletion. Store the backend, opaque object key, byte count, content type and SHA-256 in SQL. Use a private bucket and server-generated keys such as workspaces/{workspace_uuid}/meetings/{meeting_uuid}/media/{asset_uuid}. Keep titles, permissions, searchable transcripts and summaries in the application database. Resolve legacy media_path rows through the filesystem adapter until migration is verified.
3. **First end-to-end import.** Pilot Google Meet with one authorized organizer and one completed recording. Use personal OAuth, Meet conference records and Drive file access. Let the user select a recording and destination project. Verify workspace membership and creation rights. Reserve a unique import by workspace, provider, authorized account and source file ID. Stream the file, verify size and integrity, commit the media reference, then enqueue transcription exactly once with recovery for interrupted jobs. Keep provider originals untouched. Never grant calendar access merely to import a file.
4. **Playback and recovery.** Replace direct FileResponse for object-backed recordings with authenticated range streaming. Preserve meeting visibility and share permissions. Give FFmpeg and transcription isolated temporary files and clean them on success, failure and restart. Test seek, duplicate delivery, interrupted uploads, object-store outage, tenant isolation, legacy playback and scoped deletion. Extend deploy/backup.sh beyond SQLite and uploads. Restore SQL plus objects on a separate test instance and verify checksums before migration.
5. **Expand.** Add Zoom cloud recordings and Teams recordings through separate delegated adapters. Enable verified notifications or reconciliation after manual imports work. Calendar sync remains optional. Evaluate bots separately for meetings without accessible recordings.

**Data boundary** — Local storage controls the retained copy. Provider originals and any external transcription or analysis calls remain distinct. Review what leaves the server before promising local-only processing.

References include [MinIO AIStor licensing](https://docs.min.io/aistor/operations/licenses/) and the [archived community server](https://github.com/minio/minio).

## Subsequent calendar release

A user can connect Google Calendar, Outlook, or both, see upcoming meetings, open Google Meet, Zoom or Teams, and record supported browser tabs manually. A Zoom invitation on either calendar works without Zoom OAuth.

**Deferred** — Calendar writes, organization-wide grants, shared calendars, embedded calls, unattended bots and reminders.

## 1. Architecture and ownership

~~~text
React /calendar and /settings
    │ Bearer token through services/api.ts
    ▼
Caddy /api/* → FastAPI /calendar/* → current user + workspace
    │                                  │
    ├── OAuth service ──────────────── encrypted connections in SQLite
    ├── Calendar service ───────────── Google Calendar / Microsoft Graph
    │                                  │
    │                            private event cache
    ▼
Join in browser → user selects tab and audio → UploadCard
    → useUploadMeeting → POST /meetings → existing transcription queue
~~~

| Responsibility | Repository change |
| --- | --- |
| Navigation | Register /calendar in frontend/src/App.tsx. Add My Calendar to navigation and Connected Accounts to the personal section of pages/Settings/SettingsPage.tsx for every role. |
| Calendar UI | Add pages/Calendar/CalendarPage.tsx, components/calendar/ConnectedAccounts.tsx and EventCard.tsx. Share a meeting URL parser and launch control with components/meeting/NewMeetingModal.tsx. |
| API and cache | Extend frontend/src/services/api.ts and hooks/useApi.ts. Add typed DTOs and English and Arabic strings with RTL support. |
| FastAPI | Register api/routes/v1/calendar_routes.py in backend/app/main.py. Add schemas/calendar.py, repositories/calendar_repository.py and services/calendar/ under backend/app. |
| Provider boundary | Implement google.py and microsoft.py behind a CalendarProvider interface. Keep OAuth exchange, credential storage, event normalization and refresh scheduling separate. Use the existing httpx and cryptography dependencies and a maintained OIDC library for token validation. |
| Storage | Register new SQLAlchemy models in database/db.py before create_all. Add explicit versioned migrations for later column changes. Test against a copy of an existing database and an empty database. |

### Provider interface

~~~python
class CalendarProvider(Protocol):
    def authorization_url(self, state, challenge, nonce): ...
    async def exchange(self, code, verifier, redirect_uri): ...
    async def refresh(self, refresh_token): ...
    async def list_page(self, access_token, start_utc, end_utc, cursor=None): ...
~~~

Return normalized pages and opaque continuation tokens. Translate provider errors to stable application codes. A provider must never select a workspace, create a meeting, or assign project visibility.

## 2. Provider configuration and permissions

Register separate web applications for development and production. Enable Google Calendar API and configure the Google consent screen and test users. Register a Microsoft Entra web app with the intended organizational and personal account audience. Confirm tenant consent restrictions and Google verification requirements before public launch.

| Provider | Delegated permissions proposed for v1 | Read operation |
| --- | --- | --- |
| Google | openid, email, https://www.googleapis.com/auth/calendar.events.owned.readonly | GET https://www.googleapis.com/calendar/v3/calendars/primary/events with timeMin, timeMax, singleEvents=true, orderBy=startTime and pageToken |
| Microsoft | openid, email, offline_access, Calendars.Read | GET https://graph.microsoft.com/v1.0/me/calendarView with startDateTime, endDateTime, $select and @odata.nextLink |
| Zoom | None for joining | Extract an approved Zoom invitation link from the connected calendar or pasted URL. |

Read only the default calendar per provider initially. Google owned-event access covers owned calendars, so enforce the primary-calendar restriction in the adapter. Microsoft Calendars.Read allows reading invitation text for third-party links that may be missing from structured fields. Evaluate Calendars.ReadBasic if text extraction is disabled. Do not request write, recording or directory-wide permissions during initial consent.

**Public callback examples** — Replace the host with the actual deployment and register both exact URLs.

~~~text
https://meet.example.com/api/calendar/oauth/google/callback
https://meet.example.com/api/calendar/oauth/microsoft/callback
~~~

deploy/meetscribe.caddy strips /api before FastAPI. For a direct local API use http://localhost:8000/calendar/oauth/{provider}/callback with the provider name substituted, and the React origin http://localhost:3000. Keep a consistent hostname for cookies. Configure explicit allowed origins. Never derive callback URLs from untrusted request headers.

Add CALENDAR_ENABLED, CALENDAR_PUBLIC_API_BASE, FRONTEND_ORIGIN, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET, MICROSOFT_TENANT, CALENDAR_KEY_ID and CALENDAR_ENCRYPTION_KEY to server settings and deployment templates as placeholders. Use a secret store or restricted service environment. No provider secret belongs in VITE variables, database backups or browser storage.

## 3. Secure account connection

1. The signed-in user clicks Connect. Axios calls an authenticated start endpoint. Resolve user and workspace from the existing login. Reject missing workspace context until a legacy account has a defined private scope.
2. Create a single-use state with a 10-minute expiry, OIDC nonce and PKCE S256 verifier. Store the state hash, encrypted verifier, owner, provider and a random browser-binding hash. Set a short-lived HttpOnly, SameSite=Lax cookie, Secure in production. Use a top-level GET callback. Support Google offline access and Microsoft offline_access.
3. Redirect to the provider. The return navigation cannot carry the Axios bearer header. Validate state, cookie, provider and expiry, consume the state atomically, then exchange the code server-side. Validate ID token signature, issuer, audience, nonce and expiry with the provider's discovery metadata. Use issuer and subject as identity. Email is a display label only.
4. Store a short-lived encrypted pending grant. Redirect to a fixed frontend completion route with a single-use opaque handle in the URL fragment. Remove it immediately. The frontend confirms via authenticated POST. Require the original user, workspace and active membership before activating the connection. A logout or account switch must never attach a grant to the new session.
5. Encrypt refresh credentials with authenticated encryption bound to owner, workspace, provider and connection ID. Keep access tokens server-side. Serialize refreshes per connection, replace rotated refresh tokens atomically and retain the existing token if a response omits a replacement. Missing offline credentials on initial consent require reconnect.
6. On disconnect invalidate the connection generation, stop refreshes, clear tokens, cached events and pending grants, and remove client queries. In-flight responses must check the generation before writing. Offer provider-side revocation instructions where needed. Explain that existing recordings retain their own access rules.

Redact OAuth query strings, event titles, invite URLs, tokens and response bodies from Caddy, application logs, analytics and Langfuse. Use no-store responses and a restrictive referrer policy. Keep calendar content out of AI prompts until a user explicitly selects content for processing.

## 4. Storage model

| Table | Key fields and constraints |
| --- | --- |
| calendar_connections | UUID, workspace_id, user_id, provider, issuer, subject, display_email, encrypted_credentials, key_id, granted_scopes, state, generation, last_success_at, retry_after, lease_until. Unique workspace_id + user_id + provider. Require confirmation before replacing an account. |
| calendar_oauth_attempts | state_hash, browser_hash, user_id, workspace_id, provider, nonce, verifier_ciphertext, pending_grant_ciphertext, handle_hash, expires_at, consumed_at. Expire and purge abandoned attempts. |
| calendar_events | connection_id FK, provider_calendar_id, occurrence_key, start_utc, end_utc, source_timezone, all_day_dates, platform, encrypted_title, encrypted_join_url, snapshot_id. Unique connection_id + provider_calendar_id + occurrence_key. Index connection_id + start_utc. |
| recording_imports (later) | workspace_id, user_id, connection_id, provider_file_id, status, lease_until, attempts, meeting_id, destination, error_code. Unique owner + workspace + provider account identity + recording file ID, including after reconnect. |

Resolve event access through its owned connection on every query. Never expose raw provider payloads. Avoid persisting invitation bodies, attendee lists and organizer addresses. Use occurrence identifiers, not a recurring series URL. Store date-only events as local dates and display timed events using the user's IANA timezone. Treat the same invitation on two accounts as separate source records. Group visually only when a strong matching identifier and start time agree.

## 5. API contract

Paths below are FastAPI paths before the production /api prefix. Require authentication except for the state-validated provider callback. Reject arbitrary provider names. Never accept user_id or workspace_id as authority from the browser.

| Method and path | Result |
| --- | --- |
| POST /calendar/connections/{provider}/start | 200 with authorization_url and expiry |
| GET /calendar/oauth/{provider}/callback | 303 to a fixed completion page or sanitized error |
| POST /calendar/connections/confirm | 201 after consuming the pending handle |
| GET /calendar/connections | Provider, masked account label, status, last sync and next retry |
| DELETE /calendar/connections/{id} | 204 after local disconnect and cleanup |
| POST /calendar/connections/{id}/sync | 202 for a coalesced refresh request |
| GET /calendar/events?from=…&to=…&cursor=… | Paginated owned occurrences and per-provider freshness. Cap requests to 30 days. |
| GET /calendar/events/{id}/join | Return a validated URL only to the owner. Open from an explicit user action. |

Example response for the event list

~~~json
{
  "items": [{
    "id": "evt_42",
    "source": "google",
    "platform": "zoom",
    "title": "Project review",
    "start_utc": "2026-12-14T08:00:00Z",
    "end_utc": "2026-12-14T08:30:00Z",
    "can_join": true
  }],
  "next_cursor": null,
  "sources": [{"provider": "google", "status": "connected", "stale": false}]
}
~~~

Use 404 for unavailable or foreign resources. Reserve HTTP 401 for an invalid MeetScribe session. The current Axios interceptor logs users out on 401. Map revoked provider credentials to reconnect_required and return 409 on an explicit sync request. If one provider fails, return the other provider's events and a visible stale indicator.

## 6. Synchronization and meeting detection

**Proposed defaults** — Sync on connect and on calendar open if stale. While the page is visible, refresh every 15 minutes with jitter. Offer manual refresh with a 60-second cooldown. Show the last successful sync. This version does not promise updates while the browser is closed.

- Use a separate lightweight calendar task loop in the FastAPI lifespan. Store due work and expiring leases on connections. The existing services/job_queue.py requires a meeting ID, starts one worker and registers only transcribe. Do not create placeholder meetings or block transcription for calendar polling.
- Fetch a rolling 30-day snapshot. Follow Google nextPageToken or Graph nextLink to completion, validating provider hosts. Use explicit UTC offsets and request UTC responses from Graph. Fetch outside SQLite write transactions. Stage results and replace the covered range atomically only after all pages succeed. Discard cancelled instances and remove vanished occurrences. Preserve the last good snapshot on partial failure. Purge expired data and stale snapshots after a proposed 24-hour outage.
- On 429 honor Retry-After. Retry transient network and 5xx failures with capped exponential backoff and jitter. Refresh an expired token once. Stop on invalid_grant. Distinguish consent failures from missing recording licenses. Reclaim expired leases after restart.
- Prefer Google conferenceData.entryPoints for video and hangoutLink, then Graph onlineMeeting.joinUrl. Fall back to location and sanitized invitation text. Parse HTML without rendering it. Present multiple valid links for selection instead of guessing.
- Validate HTTPS, hostname boundaries and recognized invitation paths. Support meet.google.com, zoom.us and its legitimate subdomains, teams.microsoft.com and teams.live.com initially. Reject embedded credentials, nonstandard ports, lookalike domains and unknown redirectors. Keep required passcodes intact. Never fetch arbitrary invitation URLs server-side.
- Use React Query keys containing user, workspace, connection and date range. Remove private queries on logout, workspace switch and disconnect. No persisted browser cache. Avoid popup blocking by presenting a validated launch anchor after lookup with noopener and noreferrer.
- If traffic grows, evaluate provider-specific incremental sync or notifications. Do not combine Google's rolling time filters with syncToken. Keep a periodic reconciliation path before enabling unattended scheduling.

## 7. Recording and optional integrations

### Manual recording in the first release

Keep the existing UploadCard mounted. Show separate Join and Record buttons. Joining opens the provider. Recording requires a user gesture, participant notice and required consent, tab selection and shared audio. Explain microphone denial and missing tab audio. Offer file upload for unsupported browser or desktop calls. Keep a failed upload available for retry while the page remains open.

Use NewMeetingModal.handleUpload with context, projectId, departmentId and diarize. Let the user review the destination before recording. Never copy invitation text or passcodes into context. Preserve server checks for meetings.create, project, department and workspace. The existing upload starts transcription. Calendar sync alone must never incur transcription charges.

### Platform recording import details

| Platform | Separate integration work | Pilot gate |
| --- | --- | --- |
| Google Meet | Resolve the authorized conference record and recording artifact, then retrieve the Drive file with sufficient separate consent. | Validate organizer access, Drive download permissions and verification requirements. |
| Zoom | Add user OAuth for cloud recording access. Start with manual selection. Later subscribe to recording.completed, validate signatures and timestamps, acknowledge quickly and process asynchronously. | Validate a licensed host account, duplicate deliveries and expired download credentials. |
| Teams | Resolve the online meeting and recording via Graph. Evaluate delegated OnlineMeetingRecording.Read.All and any required lookup permissions. | Pilot with an eligible work or school account and tenant approval. Hide unsupported personal-account import. |

Do not match recordings by title alone. Require user confirmation for ambiguous recurring meetings. Extract a common ingestion service from meeting_routes.py. Authorize at request and execution, reserve an idempotency key, stream to temporary storage with size and timeout limits, validate media, create one meeting, then enqueue transcription. Recover after a crash between creation and enqueue. Clean temporary files on every terminal path. Keep private calendar data separate from the newly shared project recording.

### Optional meeting assistant

Only pilot if unattended attendance is required. Compare managed and self-hosted options against the same consent, retention, waiting-room, concurrency, reliability and cost tests. Require an explicit per-occurrence opt-in, visible bot identity, cancellation, admission timeout and duplicate prevention. A scheduled worker must operate independently of the browser and recheck changed or cancelled events. No bot vendor or spending commitment is assumed.

## 8. Verification checklist by feature

| ID | Deliverable | Release gate |
| --- | --- | --- |
| 1 | URL parser, paste-link flow and existing recording UI | Test real two-party calls on all three platforms in desktop Chrome and Edge. Document actual audio support and fallbacks. |
| 2 | Tables, OAuth lifecycle, Google adapter and My Calendar | Connect, refresh after restart, reject replay and mismatched users, disconnect and verify cleanup. |
| 3 | Microsoft adapter and combined agenda | Validate personal and organization accounts, denied consent, direct and embedded links, recurring exceptions, cancellations and Cairo daylight-saving changes. |
| 4 | Pilot and deployment | Test two users including an admin in one workspace, a workspace switch, partial provider failure, stale cache and unchanged upload behavior. |
| 5 | Recording imports and optional bot pilots | Approve only after validating permissions, recording access, privacy and measured cost per processed hour. |

**Automated checks** — Add pytest coverage under backend/app/test using mocked HTTP responses and isolated SQLite. Cover pagination failure, credential rotation, stale write after disconnect, foreign event IDs, duplicate callbacks and job recovery. Add Vitest coverage for link validation, RTL, account switches, unsupported capture and stale badges. Run the following from the repository root in the configured development environment.

~~~powershell
Push-Location backend
python -m pytest app/test
Pop-Location
Push-Location frontend
npm run lint
npm test
npm run build
Pop-Location
~~~

**Rollout** — Back up SQLite and test restoration. Deploy additive tables with the feature off. Configure exact redirect URLs and redact callback logs. Enable a small pilot, then expand by provider. Monitor sync latency, throttling, reconnect rates, missing links and duplicate imports using aggregate counts. Disable new connections and polling on rollback while keeping disconnect available. Preserve existing recordings and uploads.

**Open deployment inputs** — Production host, provider app registrations, Microsoft audience, pilot accounts and retention approval. These are needed for live validation. No provider accounts, subscriptions or infrastructure changes are required to review this plan.

## Official technical references

- [Google Calendar events and scopes](https://developers.google.com/workspace/calendar/api/v3/reference/events/list)
- [Google web server OAuth](https://developers.google.com/identity/protocols/oauth2/web-server)
- [Microsoft Graph calendarView](https://learn.microsoft.com/en-us/graph/api/calendar-list-calendarview?view=graph-rest-1.0)
- [Microsoft authorization code flow](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow)
- [Teams recording permissions](https://learn.microsoft.com/en-us/graph/api/onlinemeeting-list-recordings?view=graph-rest-1.0)
- [Zoom webhooks](https://developers.zoom.us/docs/api/webhooks/)
- [Google Meet artifacts](https://developers.google.com/workspace/meet/api/guides/artifacts)
- [Browser media capture](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia)
