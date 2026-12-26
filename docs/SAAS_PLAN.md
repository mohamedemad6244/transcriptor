# Dawwin as a multi-tenant SaaS: the plan

Written 2026-12-23, on branch `new-ui`. It covers two jobs that depend on each other:
connecting the new Dawwin screens to the system, and making the system safe to sell to
many companies from one installation.

## 1. Where we are today

### Already there

| Area | What exists |
|---|---|
| Tenants | Workspaces. Meetings, projects, users, roles, departments and personal integrations carry a `workspace_id`. |
| Sign in | Username, password and a workspace code. Usernames are unique inside a workspace. |
| Access | Roles with per-action permissions and a reach (own, department, departments I head, all). Checked in the API. |
| Storage | Recordings on disk or in S3, in a folder per workspace. |
| API | 96 endpoints, an OpenAPI file and a Postman collection in `docs/api`. |
| New UI | A finished app for every existing screen, with the landing page and sign up, is in `frontend/`, in place of the old app. See Phase 3. |

### Missing for a SaaS

| Gap | Why it matters |
|---|---|
| No public sign up | A company cannot start without us creating its workspace by hand. |
| Users have no email | No confirmation, no password reset by email, no invitations. |
| Server-wide settings | The Odoo connection, the glossary and the AI keys are one set for the whole server. Two companies cannot have different Odoo servers. Only an admin of the "main" workspace can change them. |
| Usage is not per tenant | Usage logs and jobs have no `workspace_id`, so we cannot show a company its usage, limit it, or bill it. |
| One shared queue | One big upload from one company delays everyone. |
| Isolation is checked in Python | Most lists load every row, then filter. One forgotten check leaks data across companies. Search also reads all tenants, then filters. |
| SQLite | One writer at a time, one machine, no row-level protection. |
| No plans, limits or payments | Nothing stops a free account from transcribing 500 hours. |
| No rate limits | Sign in and public pages can be hammered. |
| No operator tools | No way for us to see tenants, suspend one, or help a customer. |
| No legal pages or data deletion | Needed before taking real customer recordings. |

## 2. Decisions to make first

These change the work, so they come before code. My recommendation is first in each row.

| Decision | Options | Recommendation |
|---|---|---|
| How people sign in | (a) Email and password, workspace picked after. (b) Keep username plus workspace code. | (a) for new accounts, and keep (b) working for existing ones. |
| Tenant address | (a) One address for all, workspace chosen after sign in. (b) A subdomain per company. | (a) now. Subdomains can come later without changing data. |
| Database | (a) PostgreSQL with a `workspace_id` on every table. (b) A database per company. | (a). One database is far cheaper to run, and row-level security gives a second lock. |
| AI keys | (a) Our key, usage counted and limited per plan. (b) Each company brings its own key. | (a), with (b) as an option on the top plan. |
| Payments | (a) Paymob or Tap, for Egypt and the Gulf. (b) Stripe. (c) Manual invoices at first. | (c) for the first customers, then (a). Stripe does not serve Egyptian businesses directly. |
| Where data lives | One region to start. | Pick one close to the first market and say so in the privacy page. |
| Odoo | Per workspace, optional. | Each workspace saves its own Odoo address and key. |

## 3. The phases

Each phase ends with something that works and can be shown. Sizes are rough: S is a few days,
M is one to two weeks, L is three weeks or more, for one developer.

### Phase 0 — Foundations (M)

Nothing visible changes, but everything later needs it.

1. **Move to PostgreSQL.** Add Alembic migrations in place of the "add a column at startup" code. Write a one-off script that copies the current SQLite data.
2. **Search.** Replace the SQLite FTS table with PostgreSQL full-text search, with `workspace_id` in the index.
3. **Tag every row with its tenant.** Add `workspace_id` to usage logs, jobs and settings. Fill it for old rows.
4. **One place that scopes queries.** A small helper that every list goes through, so a query without a workspace cannot be written by accident. Lists filter in the database, not in Python.
5. **A test that tries to cross tenants.** Two workspaces; for every endpoint, a user of one asks for the other's data and must get 404. It runs in CI and fails when a new endpoint forgets the check.
6. **Row-level security** in PostgreSQL as the second lock, once step 4 is done.

Done when: all tests pass on PostgreSQL, and the cross-tenant test covers every endpoint.

### Phase 1 — Accounts and sign up (M)

This opens the door, and turns on the sign up screens that are already built.

1. Email on the user, unique across the system. Existing usernames keep working.
2. `POST /auth/register`: name, email, password. Same answer whether or not the email exists.
3. Confirmation email, and password reset by email. Needs an email service (for example Amazon SES, Resend or Postmark).
4. Create the first workspace: the new user becomes its admin; the `with_departments` option stays.
5. Invitations by email, in place of "an admin types a temporary password".
6. Rate limits on sign in, register and reset. A lock after repeated wrong passwords.
7. Sign in sessions: a short-lived token plus a refresh cookie, and "sign out everywhere".
8. Frontend: set `SIGNUP_OPEN = true`, connect the two callbacks, add `/meetings?new=1`.

Done when: a stranger can sign up, confirm, create a workspace, invite a colleague and upload a meeting, with no help from us.

### Phase 2 — Per-tenant settings (S to M)

1. Odoo connection, glossary and summary language become per workspace. The workspace admin edits them.
2. Server-wide settings (AI keys, storage, models) move out of the app screens into an operator-only area.
3. Remove the "main workspace admin" special case.

Done when: two workspaces send tasks to two different Odoo servers.

### Phase 3 — Every screen in the new design (L)

The whole app moves to the Dawwin look, not only the first seven screens. The design's own
screen map (`ScreenMap` in the wireframes project) lists 18 screens for the 96 endpoints.
A SaaS adds six more that have no endpoints yet.

**Step 0, once: the shared base.** Colours and sizes from `ds/dawwin/tokens.json`, the page
frame (sidebar, top bar, phone bottom bar), and the basic parts: button, input, select, tag,
tabs, card, table, dialog, toast, empty state, loading state. Every screen below is built from
these, so a screen without its own picture still looks like Dawwin.

**Design status** is what I found in `Dawwin/` and `dawwin-kit/` on 2026-12-23.

**Update, later the same day:** the designer delivered a finished React app, not pictures:
`Dawwin/dawwin-frontend-app-v3.zip`. It is now in the repo as `frontend/`, in place of the old
one. It has every screen of rounds 1 to 3 and uses all 95 endpoints.
So Phase 3 becomes "check this app against the real backend, then switch to it", not "build
each screen". Round 4 (the SaaS screens) is still not designed or built. See section 3a.

| Round | Screen | Address | Design files found | Backend ready |
|---|---|---|---|---|
| 1 | Sign in, reset, first password | `/login` | Yes: UiSignIn, UiPSignIn, UiSReset, UiSPassword | Yes |
| 1 | Meetings list | `/meetings` | Yes: UiMeetings, UiPMeetings, UiSEmpty | Yes |
| 1 | New meeting | `/meetings?new=1` | Yes: UiNew, UiPNew, UiSUpload | Yes |
| 1 | Processing | `/meetings/:id` | Yes: UiProcessing, UiPProcessing, UiSFailed | Yes |
| 1 | Meeting results (6 tabs) | `/meetings/:id` | Yes: UiMeeting, UiDMeeting, 4 tab pictures, 5 phone files, UiSNoSummary | Yes |
| 1 | Review and send to Odoo | inside the meeting | Yes: UiSend, UiPSend, UiSSent, UiSPartial, UiSOdoo | Yes |
| 1 | Ask all meetings | `/ask` | Yes: UiAsk, UiPAsk, UiSNoAnswer | Yes |
| 2 | Today (overview and agenda) | `/` and `/calendar` | Built in the new app; no picture | Yes |
| 2 | Tasks | `/tasks` | Built in the new app; no picture | Yes |
| 2 | Search | `/search` | Built in the new app; no picture | Yes |
| 3 | Projects | `/projects` | Built in the new app; no picture | Yes |
| 3 | Weekly summary | `/digest` | Built in the new app; no picture | Yes |
| 3 | Public shared page | `/share/:token` | Built in the new app; no picture | Yes |
| 3 | Team | `/users` | Built in the new app; no picture | Yes; invitations by email come in Phase 1 |
| 3 | Roles and departments | inside Team | Built in the new app; no picture | Yes |
| 3 | Workspace (name, switch, ownership) | inside Settings | Built in the new app; no picture | Yes |
| 3 | Settings (Odoo, glossary, costs) | `/settings` | Built in the new app; no picture | Changes in Phase 2 (per workspace) |
| 3 | Connected apps | inside Settings | Built in the new app; no picture | Yes |
| 3 | Account (profile, password, own Odoo key) | inside Settings | Built in the new app; no picture | Yes |
| 4 | Confirm email, accept an invitation | `/confirm`, `/invite/:token` | Not found | No: Phase 1 |
| 4 | First steps after sign up | `/welcome` | Partly: JoinReady | No: Phase 1 |
| 4 | Plan and usage | inside Settings | Not found | No: Phase 4 |
| 4 | Billing and invoices | inside Settings | Not found | No: Phase 5 |
| 4 | Limit reached, trial ended, payment failed | messages | Not found | No: Phases 4 and 5 |
| 4 | Operator area (ours, not the customer's) | separate address | Not found; can be plain | No: Phase 6 |

Two old addresses have no place in the new map and need a decision: `/gaps` (project review)
and `/analytics` (same page as the overview today).

**3a. State of the new app (`frontend/`, version 4)**

Version 4 (2026-12-26) redesigned every page inside the app, renamed Weekly summary to Reports and
insights, and added the interest form (`/contact` and the landing page). The backend now has
`POST /public/interest` (public, checked fields, consent required, robots ignored, 5 per address in
10 minutes) and `GET/PATCH/DELETE /admin/interest` for the owner of the product only. Not done yet:
an email for each new request, a lead in our own Odoo CRM, and a screen for the list.

The old app is removed; the new app now lives in `frontend/`.

Checked on 2026-12-23 against a test backend, signed in as an admin, a department manager
(the built-in Manager role, head of one department) and a normal member. Each opened 20 pages
and a meeting of their own, and pressed share, export, edit details, add a task and save notes
where the button showed. No script errors, and the server refused nothing for missing
permission (no 403). What did fail is expected on the test server: the Odoo lists answered 502
because no Odoo is connected, and a meeting the person may not see answered 404. The manager
saw Team with People only; the member saw no Team and no Share button. The app has 16 tests
and the backend 187; all pass.

Done:

| Was open | Now |
|---|---|
| Real permission names | `src/app/can.js` uses the names from `GET /permissions`. `server_admin` from `GET /access/me` decides the Odoo connection, the system settings and removing glossary terms. Odoo buttons and requests follow `odoo.send`, `odoo.sync` and `odoo.message`. The buttons on a meeting (share, export, edit, delete, tasks, summary, transcript, notes) follow the action and its reach. |
| Blocking a person | "Stop account" sends `block`, "Pause" sends `hold` with a date, and both end with `activate`. Tried in the browser; the backend stored each one. |
| 55 answers read by guesses | Every answer was read in the FastAPI code. `src/api/shapes.js` reads the real fields only. The backend documents all 55 in `app/schemas/response_docs.py`, and `app/test/test_response_docs.py` fails when an answer changes. `docs/api/openapi.json` has them. |
| Saved names | A person signed in to the old app stays signed in and keeps the language and theme (`tr_token`, `ms-lang`, `tr-theme`). Tried in the browser. |
| Return address of connected apps | The backend sends `code` and `state` to `/platform-callback.html`, and the app remembers the provider. Tried with a made-up code only. |
| The new look (versions 3 and 4) | Added without changing any package. The permission rules above were carried into the new pages. |

Still open:

1. **`/gaps`** (project review) has no page in the new app.
2. **The SaaS pages**: confirm email, invitations, plan and usage, billing, operator area. They
   wait for their endpoints (Phases 1, 4, 5, 6).
3. **Not tried yet:** a real upload, real audio playback, a real Odoo, a real connected app, and
   most actions that create or change things. Tried: saving a role, and stopping, pausing and
   starting an account.
4. **A meeting does not say which department it is in or what the person may do with it.** With
   the reach "department" or "heads" the app shows the button and the server decides. Adding this to
   the meeting answer would make it exact.
5. **An admin of a second workspace** (not the main one) was checked by test only, not in the browser.
6. **The names of the permissions are in English only.** They come from `GET /permissions`.
7. **Still JavaScript.** Converting to TypeScript is a later decision.
8. **The month's cost on Today counts every workspace.** `GET /dashboard/overview` reads the
   usage log without the workspace. This belongs to Phase 0.

**How each screen is built**

1. Read its picture and its source file; check the field names in `docs/api/openapi.json`.
2. Document any undescribed answer the screen uses (all JSON answers are described now; keep it so).
3. Build it from the shared parts, with all its states: loading, empty, error, no permission.
4. Compare with the picture in Arabic and English, light and dark, at 390, 768 and 1440.
5. Remove the old screen only when the new one does everything it did.

**If a screen has no design when its turn comes,** there are two ways: wait for the design, or
build it from the shared parts and the nearest designed screen (Tasks from the meeting's task
list, Projects and Team from the meetings list, Settings from the send form). The second keeps
the app in one look and is easy to adjust when the picture arrives.

Done when: no address in the app shows the old look, in either language or theme.

### Phase 4 — Plans, limits and usage (M)

1. Plans as data: hours of audio per month, seats, storage, which features.
2. Count usage per workspace: audio minutes, AI cost, storage, seats.
3. Enforce limits at upload and at invite, with a clear message and what to do next.
4. A usage page for the workspace admin.
5. A trial: for example 14 days or 5 hours, whichever ends first.
6. Fill the real prices in `landing/copy.ts`.

Done when: a workspace that reaches its limit is stopped politely, and its admin can see why.

### Phase 5 — Payments (M)

1. Start with manual invoices: we set the plan and renewal date by hand in the operator area.
2. Then connect a payment provider: checkout, renewals, failed payment, cancel, invoices.
3. A grace period before a workspace becomes read-only, and never delete data for non-payment without warning.

Done when: a customer can pay and upgrade without talking to us.

### Phase 6 — Running it for many tenants (M)

1. **Fair queue.** A real job queue (for example Redis with a worker process) with a per-workspace limit on jobs running at once.
2. **Operator area**, separate from the customer app: list of workspaces, usage, plan, suspend, and "view as" with the customer's consent and a log entry. Its API is designed in `docs/api/ADMIN_API_DESIGN.md`.
3. **Audit log** per workspace: who signed in, who changed roles, who exported or shared a meeting.
4. **Backups** every day, and a restore that has actually been tried.
5. **Monitoring and alerts:** errors, queue length, failed transcriptions, AI spend per day.
6. **Uploads straight to storage** with signed links, so large files do not pass through the API server.

Done when: one tenant's heavy day does not slow the others, and we find out about a failure before the customer does.

### Phase 7 — Trust and launch (S to M)

1. Privacy policy and terms, in Arabic and English, linked from sign up.
2. Export all my workspace's data; delete my workspace, with a waiting period.
3. How long recordings are kept, as a workspace setting.
4. Two-step sign in for admins.
5. A security review of sign up, sharing links, uploads and the operator area.
6. Status page and a support address.
7. Check the Dawwin name and domain as a trademark in the first market.

## 4. Order and what can run side by side

```
Phase 0  Foundations ─────────┐
                              ├─► Phase 1  Accounts ─► Phase 2  Tenant settings ─► Phase 4  Plans ─► Phase 5  Payments
Phase 3  Screens: the shared base and rounds 1 and 2 need nothing from the other phases and
         can start now. Round 3 follows Phase 2 for Settings. Round 4 follows Phases 1, 4, 5.
Phase 6 and 7 run before launch; the fair queue and backups should not wait until the end.
```

Shortest path to a first paying customer: Phases 0, 1, 2, round 1 of Phase 3,
the limits part of Phase 4, manual invoices from Phase 5, and backups plus the two legal pages.

## 5. Main risks

| Risk | What reduces it |
|---|---|
| A data leak between companies | The cross-tenant test, scoped queries and row-level security from Phase 0. |
| AI cost above what a plan pays for | Usage counted per workspace and limits enforced before the first public sign up. |
| The database move breaks existing data | A copy script run on a backup first, and the SQLite file kept untouched. |
| Building screens on undocumented answers | Document the answers each screen uses before building it. |
| Sign up abuse (fake accounts, free hours) | Email confirmation, rate limits, and a small trial allowance. |
| Arabic transcription quality on real customer audio | A small set of real recordings to test each model change against. |

## 6. Not in this plan

- The Chrome extension that records meetings (see `CHROME_EXTENSION_PLAN_AR.md`).
- Mobile apps.
- Drawing new designs. The plan says which screens need one; it does not make them.
