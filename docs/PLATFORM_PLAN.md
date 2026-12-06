# MeetScribe Platform Plan

From a single-company Arabic tool to a multi-language meeting platform that works without Odoo, runs as a SaaS, and answers questions across all meetings (RAG).

This is a plan only. Nothing in it is built yet. The finished work so far is listed in [ROADMAP.md](ROADMAP.md).

---

## 1. What this plan assumes

**How the four requests are read:**

| Request | Read as |
|---|---|
| "Support more languages" | Any meeting language is transcribed, summarised and searched well, including mixed-language meetings. The interface is available in more than Arabic and English. |
| "Create user without Odoo" | The whole product is usable with no Odoo at all. A user can already be created without an Odoo link today; what is missing is that tasks, assignees, due dates, progress and invitations only become real through Odoo. |
| "Make it a SaaS" | Many companies sign up by themselves, each sees only its own data, pays by plan, and nobody edits a `.env` file. |
| "Build RAG" | Ask questions across all meetings of a project or workspace and get answers with links to the exact moment, plus semantic search. |

**Estimates** are working days for one developer who knows the codebase. They are estimates, not commitments. They leave out legal review, human translation of the interface, and the waiting time of a beta.

---

## 2. Where the project is today

Facts from the code, which drive the order of the phases.

**Tied to Arabic**
- [transcription_service.py](../backend/app/services/transcription_service.py) sends `"language": "ar"` and, for speaker mode, `languages[] = ["ar", "en"]`.
- [transcript_cleanup.py](../backend/app/services/transcript_cleanup.py) builds an Egyptian-Arabic prompt, and its filter **deletes every line that is neither Arabic nor English**. A French or German meeting would lose its text.
- [llm_service.py](../backend/app/services/llm_service.py): the system prompt, the summary, translation and correction prompts are written in Arabic and ask for Arabic output. The correction pass only knows "English words written in Arabic letters".
- [meeting_model.py](../backend/app/models/meeting_model.py) has one translation column, `segments_en`.
- [search_service.py](../backend/app/services/search_service.py) normalises Arabic letters and strips Arabic prefixes for every query.
- The interface has two locales (English keys plus `ar.ts`). Text direction is decided by a copy-pasted `/[؀-ۿ]/` check in several components.
- [export_service.py](../backend/app/services/export_service.py) and the errors in [odoo_service.py](../backend/app/services/odoo_service.py) contain Arabic text.

**Tied to Odoo**
- A task exists only as an entry inside `meetings.summary` (JSON). It has no id. It is matched by its text (`assignments`, the `meeting_id::task` key) and edited by its position in the list.
- Regenerating a summary replaces the list, so owner and due-date edits are lost.
- Status, progress and deadline come only from Odoo. Without Odoo a task can never be "done".
- `users` has no email column. Invitations show a temporary password in clear text for the admin to pass on.

**Tied to one company on one machine**
- SQLite, with startup migrations that use `PRAGMA` and FTS5 (both SQLite-only).
- Uploads are files in a local folder; the 24 MB limit is the transcription API's per-request limit.
- Jobs run in a thread inside the web process.
- One set of settings and one set of credentials (OpenAI, Odoo, Langfuse) for everybody.
- A default admin with password `admin123`; the login token is kept in the browser's `localStorage`.
- No `org_id` anywhere.
- **Lists load everything, then filter in Python.** The dashboard, the tasks list and the Odoo sync read every meeting with its full transcript and apply the visibility rule in code (`visible(user, ...all())`, `get_all_meetings`). There is no pagination. This is fine for 10 meetings and fails at thousands.
- **Many requests per meeting.** Splitting at silences sends roughly 200–300 transcription requests per hour of audio, four at a time. With many customers on one vendor key, the vendor's rate limit becomes the bottleneck.

**Ask (the current "RAG")**
- `LLMService.ask` puts the whole material of one meeting in the prompt, with the last 6 chat turns. It cannot look across meetings, and a very long meeting will hit the model's context limit.

**Not yet committed or verified**
- 55 files are changed and uncommitted on `before-speakers`; the merge with `main` is local and unpushed.
- The newest Odoo paths (task sync, editing a sent task, email, Discuss message) have only run against fakes in tests, never against the real server. The email path already failed once on missing Odoo permissions.

---

## 3. Target picture

```
Browser (React, many locales, RTL/LTR)
        │
     API (FastAPI)  ── auth, org context, quotas
        │
 ┌──────┼───────────────┬──────────────────┐
 │      │               │                  │
Postgres             Object storage     Worker processes
 + pgvector          (audio, video,     (transcribe, translate,
 + full-text          exports)           summarise, index, sync, email)
 │                                         │
 └── one database, every row has org_id    ├── Speech provider(s)
                                           ├── LLM provider(s)
                                           ├── Embedding provider
                                           └── Integrations: Odoo, later others
```

Three ways to run the same code:
1. **SaaS**: many organisations, billing on.
2. **Self-hosted**: one organisation, billing off (what you run today).
3. **Development**: everything in Docker Compose.

---

## 4. Phase order and why

| # | Phase | Why here | Effort |
|---|---|---|---|
| 0 | Stabilise what exists | Everything else builds on uncommitted, partly unverified work | 2–3 days |
| 1 | Native tasks and users; Odoo becomes optional | Needs the smallest change and removes the biggest product limit; the new tables are needed by every later phase | 8–10 days |
| 2 | Multi-language | Independent of infrastructure, and it is the product's main promise | 12–15 days |
| 3 | Platform foundations (Postgres, storage, workers) | SaaS and RAG both need it; doing it before them avoids building each twice | 10–12 days |
| 4 | Multi-tenancy and SaaS | Needs Postgres and workers | 23–29 days |
| 5 | RAG | Needs pgvector, the segments table and the org filter | 15–20 days |
| 6 | Beta and launch | Needs all of the above | 8–10 days |

Total: roughly 80–105 working days, about 4–5 months for one developer. Phase 4 is the one most likely to run over. Phases 2 and 5 can run in parallel with 3 and 4 if a second person joins.

Phases 0–2 already give a better product for your own company, without any SaaS work.

---

## Phase 0: Stabilise what exists (2–3 days)

**Goal:** a clean, pushed baseline that is known to work against the real Odoo.

**Work**
- Commit the 55 changed files in logical commits; push the branch; open the pull request to `main` (needs your GitHub sign-in).
- Test against the real Odoo, once each: task sync after deleting a task in Odoo, editing owner and due date of a sent task, the Discuss message, and the email (needs an Odoo account with permission to create emails, or drop that path).
- Check every redesigned page in the browser in English and Arabic, light and dark. None of the recent redesign has been checked in a browser yet; it has only passed the type check and the tests.
- Change the admin password from `admin123`.
- Add a real browser test for the two flows that matter most (upload to summary; task to Odoo), so later phases cannot break them silently.

**Acceptance**
- `main` on GitHub equals what runs locally.
- A written list of what was tested by hand against Odoo, with the result.

**Risk:** the browser check finds layout problems from the bulk colour change. Budget one of the days for that.

---

## Phase 1: Native tasks and users, Odoo optional (8–10 days)

**Goal:** a company with no Odoo can invite people, assign tasks, set dates, mark them done and see progress. Odoo becomes one integration among possible others.

### 1.1 Tasks as real records

New tables:

| Table | Main columns |
|---|---|
| `tasks` | `id`, `meeting_id`, `project_id`, `title`, `description_md`, `owner_user_id` (nullable), `owner_name` (free text), `due_date` (nullable), `due_text` (what was said, e.g. "after the standup"), `status` (`open`, `in_progress`, `done`, `cancelled`), `source_time`, `origin` (`ai`, `manual`), `position`, `created_by`, `created_at`, `updated_at` |
| `task_links` | `task_id`, `provider` (`odoo`), `external_id`, `external_url`, `external_stage`, `external_closed`, `external_assignee`, `synced_at` |
| `task_events` | `task_id`, `user_id`, `kind` (created, assigned, due changed, status changed, sent), `data`, `created_at` |

Rules:
- The summary no longer owns the tasks. After a summary is generated, its action items are **merged** into `tasks`: an item that matches an existing task (normalised text, then a similarity check) updates nothing the user has edited; a new item is added; a task missing from the new summary is kept and marked "not in the latest summary".
- A user can add a task by hand and edit its title.
- Status is native. When a task is linked to Odoo, the Odoo stage is shown next to it and "done" follows Odoo.

### 1.2 Integration interface

`app/integrations/base.py` with one interface: `list_projects`, `list_users`, `create_task`, `update_task`, `fetch_task_states`, `send_message`. [odoo_service.py](../backend/app/services/odoo_service.py) becomes `integrations/odoo.py` behind it. Routes move from `/odoo/...` to `/integrations/{provider}/...`; the old paths stay as aliases for one release.

The interface is what lets Jira, Asana, Trello or Microsoft Planner be added later without touching the task pages. None of them is built in this phase.

### 1.3 Users without Odoo

- Add `email` (unique, nullable for existing rows) to `users`.
- **Invite links** replace clear-text temporary passwords: a one-time link, valid for 7 days, where the person sets their own password. The admin can copy the link, or the server sends it if mail is configured.
- **App mail**: optional SMTP settings (host, port, user, password, from). Used for invites, password reset and "a task was assigned to you". Odoo mail and Discuss stay as extra channels.
- The assignee picker lists workspace users first. Odoo users appear only when Odoo is connected.
- The Odoo column, the "Send to Odoo" buttons and the Odoo progress bars are hidden when no integration is connected.

### 1.4 Screens

- **Tasks page:** list and board views by status; filters by owner, project, due; works with no Odoo.
- **My tasks:** what is assigned to the signed-in user.
- **Summary tab:** the action-items table reads and writes `tasks`.
- **Dashboard insights:** computed from `tasks`.

### Files touched
New: `models/task_model.py`, `repositories/task_repository.py`, `services/task_service.py`, `integrations/`.
Changed: `controllers/odoo_controller.py` (assign, sync, dashboard tasks), `controllers/meeting_controller.py` (`update_action_item`), `services/dashboard_service.py`, `services/task_draft_service.py`, `services/export_service.py`, `api/routes/v1/odoo_routes.py`, `auth_routes.py`; frontend `TasksPage`, `SummaryPanel`, `AssignModal`, `OwnerPicker`, `InviteModal`, `Insights`, `UsersPage`.

### Migration of existing data
A one-off script creates one `tasks` row per action item of every meeting and one `task_links` row per entry in `assignments`. The JSON stays untouched for one release so the change can be rolled back. The script prints counts to compare: action items before, tasks after; assignments before, links after.

### Acceptance
- With Odoo settings empty: create a user by invite link, assign them a task with a due date, mark it done, see progress on the project and the dashboard.
- Regenerating a summary keeps every edited owner, date and status.
- With Odoo connected, everything that works today still works.

### Risks
- Matching regenerated action items to existing tasks will sometimes be wrong (a duplicate, or a wrong match). Keep the rule conservative, show "new from summary" items for review, and never delete.

### Deferred
Other integrations; recurring tasks; task comments; reminders.

---

## Phase 2: Multi-language (12–15 days)

**Goal:** a meeting in any supported language, or a mix of two, is transcribed, cleaned, summarised, translated and searched correctly. The interface is available in several languages.

### 2.1 Three separate settings

They are one setting today. They must be three:

| Setting | Where | Example |
|---|---|---|
| Interface language | Per user | German interface |
| Meeting language(s) | Per meeting, default per workspace and per project; "detect" allowed | Arabic + English |
| Output language for summary, analysis and answers | Per workspace, overridable per meeting | "Same as the meeting" or "Always English" |

### 2.2 Language profiles

`app/languages/` holds one profile per language. A profile is data plus a few small functions:

- code, name, script, direction (RTL or LTR)
- the language hint passed to the speech model
- the transcription prompt template (how names, numbers and mixed-in foreign terms should be written)
- dialect variants where they matter (Arabic: Egyptian, Gulf, Levantine, Modern Standard)
- the correction pass, if the language has one (see 2.4)
- the search normaliser (see 2.6)
- wording for exports

Arabic's current behaviour becomes the first profile, moved, not rewritten.

### 2.3 Transcription

- New columns on `meetings`: `language` (primary), `languages` (all expected), `language_source` (`chosen` or `detected`).
- The upload dialog asks for the language, with the workspace default preselected and a "Detect" option.
- Detection: transcribe the first pieces with no language hint and classify the text. Whether the speech API returns the detected language itself must be checked (see section 8).
- `languages[]` for speaker mode comes from the meeting, not from a constant.
- **The foreign-line filter changes meaning.** Today: delete anything not Arabic or English. New: flag a line whose script does not belong to the meeting's languages, keep the raw text, and hide it only when the meeting language was chosen by the user. With "detect", nothing is hidden.
- Repetition-loop removal stays; it does not depend on language.
- The glossary becomes per workspace and per project, with an optional language per term.

### 2.4 Correction pass

Today's pass is one case of a general rule: *a term from language B written in the script of language A*. It applies to Arabic, Persian, Urdu, Hindi, Japanese and others, and not to German or French. Each profile says whether it has a pass and gives its instruction. Languages without one skip the request and save its cost.

### 2.5 Prompts and translations

- The LLM prompts are rewritten in English with parameters: meeting languages, output language, dialect note from the profile. The Arabic wording that works today is kept inside the Arabic profile as the dialect note.
- `segments_en` becomes a `translations` table: `meeting_id`, `language`, `segments`, `status`, `error`. Any target language can be requested. Existing English translations are copied over.
- Summary and analysis remember the language they were written in, so changing the output language can offer "regenerate in German".

### 2.6 Search

- The normaliser is chosen by the language of the line: Arabic keeps today's rules; most Latin-script languages need lowercasing and accent folding; German needs ß/ss and umlaut folding; languages without spaces between words (Chinese, Japanese, Thai) need a different tokeniser and are a separate decision.
- A query is normalised with the rules of every language used in the workspace and the results are merged.
- This is finished properly in Phase 3 on Postgres; in this phase the function is split by language and tested.

### 2.7 Interface

- One helper, `textDirection(text)`, replaces the copy-pasted Arabic check and covers Hebrew, Persian and Urdu.
- Locale files beyond Arabic and English: start with the languages of the first markets (decisions 0 and 1 in section 9). Move the keys to a format translators can work with, and add a check that fails the build when a key is missing in a locale.
- Fonts: load a font per script on demand instead of one Arabic font for everybody.
- Backend texts (export labels, error messages) move to error codes and a small server-side catalogue; the Arabic strings in `export_service` and `odoo_service` go there.

### 2.8 Measuring quality

"Transcribes well" needs a number. Build a small benchmark before changing prompts:

- 3–5 recordings per language, 5–10 minutes each, with a human-checked reference transcript. Include one mixed-language recording per pair you care about, one noisy one, and one with many names and terms.
- A script that reports word error rate (character error rate for languages without spaces), how many glossary terms came out right, and cost per audio hour.
- Run it for the current model and for at least one alternative (see section 8) and keep the results in `docs/`.
- The Arabic set is the regression guard: no prompt change ships if Arabic gets worse.

### Migration of existing data
Every existing meeting gets `language = 'ar'`, `languages = ['ar', 'en']` and `language_source = 'chosen'` in the same migration that adds the columns. A column added without a backfill has already broken meeting loading once (`tags`), so the migration is not done until no row has a NULL. Existing `segments_en` are copied into `translations`.

### Files touched
`transcription_service.py`, `transcript_cleanup.py`, `llm_service.py`, `glossary_service.py`, `search_service.py`, `export_service.py`, `meeting_service.py`, `models/meeting_model.py`, new `languages/`, new `models/translation_model.py`; frontend `i18n/`, `NewMeetingModal`, `TranscriptPanel`, `SettingsPage`, every component with the direction check.

### Acceptance
- A meeting in English and in each other launch language goes from upload to summary with no line dropped, and the summary is in the chosen output language.
- A mixed Arabic and English meeting scores no worse than today on the Arabic benchmark.
- The interface runs fully in at least three locales with no missing keys.
- A search finds a word whatever its accents or letter variants in each launch language (for German, "ss" finds "ß").

### Risks
- Rewriting the prompts in English can lower Arabic quality. The benchmark exists to catch that; keep the old prompts selectable until the numbers are in.
- Language detection on short or mixed openings is unreliable. Default to "chosen by the user", offer detection as an option.
- Speaker mode takes no prompt today, so the glossary does not apply to it. Measure it separately per language.

### Deferred
Live transcription during the meeting; a bot that joins Zoom, Google Meet or Teams; languages without spaces between words; per-speaker language.

---

## Phase 3: Platform foundations (10–12 days)

**Goal:** the same product on infrastructure that can serve many companies. No new feature is visible to users in this phase.

### 3.1 Postgres and Alembic

- Alembic replaces the `MIGRATIONS` list in [db.py](../backend/app/database/db.py). The first migration is the current schema.
- JSON columns become JSONB.
- **Segments get their own table**: `segments(meeting_id, idx, start, end, speaker, text, raw, edited, language)`. Editing, search and RAG all need rows, not one JSON list per meeting.
- Search moves from FTS5 to Postgres full-text plus trigram matching, fed by the per-language normaliser from Phase 2. How well Postgres handles Arabic out of the box must be checked (section 8); the plan does not depend on it because normalisation happens in our code.
- **Filtering and paging move into SQL.** The visibility rule becomes a query condition instead of a Python filter, list endpoints return pages, and list queries stop loading transcripts. Every screen that calls `visible(...)` or `get_all_meetings` today is rewritten: dashboard, tasks, meetings list, integration sync.
- A script copies the SQLite data to Postgres and prints row counts per table for comparison.
- Tests run on Postgres (a container in CI) so there is one SQL dialect, not two.

### 3.2 Object storage

- A `storage` interface with two backends: local folder and S3-compatible (MinIO for self-hosting).
- The browser uploads directly to storage with a signed URL, in parts, so a two-hour video does not pass through the API and can resume after a network drop.
- Playback uses signed, time-limited URLs with range requests.
- Workers download to a temporary folder for ffmpeg and clean up after.
- The original file and the compressed audio are stored separately, so a retention rule can delete the video and keep the audio.

### 3.3 Workers

- The job runner moves out of the web process into its own process. The existing `jobs` table stays; on Postgres, jobs are claimed with row locks that skip locked rows, so several workers never take the same job. Redis is not needed yet.
- Job kinds: `transcribe`, `translate`, `summarise`, `analyse`, `index`, `sync_integration`, `send_email`, `export`.
- Summary and analysis become jobs (they run inside the request today and can time out on long meetings).
- Retries with backoff, a limit on parallel jobs per organisation, a stuck-job detector.
- **A shared rate limiter per vendor key**, across all workers, that respects the vendor's requests-per-minute limit, with fair turns between organisations so one company's ten-hour upload does not block everyone else. A per-organisation cap alone does not protect the shared key.
- Ask answers are streamed to the browser.

### 3.4 Providers behind interfaces

`SpeechProvider`, `LLMProvider`, `EmbeddingProvider`. Today the OpenAI calls are made directly with `httpx`. The interfaces let the benchmark from Phase 2 choose a model per language, and let an organisation bring its own key in Phase 4.

### 3.5 Packaging and operations

- Docker images for API, worker and the static frontend; a Compose file that starts everything, including Postgres and MinIO.
- Configuration only from environment variables; health and readiness endpoints; structured logs with a request id; error reporting.
- Nightly database backup, storage versioning, and one written restore drill.
- CI: tests, type check, build, image build on every push.

### Acceptance
- Killing the API during a transcription does not lose the job.
- Two workers running together never process the same meeting twice.
- A two-hour recording uploads, resumes after a forced disconnect, and plays.
- After migration, counts of meetings, segments, tasks and users match the SQLite database, and the browser test from Phase 0 passes.

### Risks
- The data migration is the one step that can lose data. Keep the SQLite file, run the migration twice on a copy first, and compare counts and a sample of meetings by hand.
- Direct browser uploads need correct cross-origin settings on the storage bucket; test with real large files early.

### Deferred
Redis and a separate queue system; a CDN for media; read replicas.

---

## Phase 4: Multi-tenancy and SaaS (23–29 days)

**Goal:** a company signs up, verifies its email, uploads a meeting and pays, with no manual step from you, and can never see another company's data.

### 4.1 Tenancy (5–6 days)

- New tables: `organisations`, `memberships(user_id, org_id, role)`, `invitations`.
- A user is global (unique email) and can belong to several organisations.
- `org_id NOT NULL` on every table that holds customer data: meetings, segments, translations, projects, tasks, task links, jobs, usage, settings, glossary, share links, integrations, conversations.
- Two layers of enforcement:
  1. every repository function takes the organisation from the request context and filters by it;
  2. Postgres row-level security as a second net, so a forgotten filter returns nothing instead of another company's rows.
- One automated test walks every route with a user of organisation A and ids from organisation B and expects "not found" each time. It runs in CI and fails when a new route forgets the filter.
- Roles per organisation: owner, admin, manager, member. A separate platform-admin role for you.
- Existing data moves into one organisation, "your company".

### 4.2 Sign-up and sessions (4–5 days)

- Sign up with email and password, email verification, password reset by emailed link.
- Sign in with Google and Microsoft (most company accounts are one of the two).
- The login token moves from `localStorage` to a secure, HTTP-only cookie with a short-lived access token and a refresh token; protection against cross-site requests; rate limits on sign-in and reset.
- No default admin in SaaS mode: the first person to sign up creates the organisation and is its owner.
- A transactional email service for delivery.

### 4.3 Settings and secrets per organisation (3 days)

- Runtime settings become per organisation: languages, glossary, visibility, retention, integrations.
- Secrets (Odoo key, an organisation's own model key) are encrypted at rest with a master key kept outside the database, and are never sent back to the browser.
- Platform-level settings (your model keys, prices, plans) are separate and only you can change them.

### 4.4 Plans, quotas and billing (6–8 days)

- Metering already exists in the usage log: audio minutes, model tokens. Add storage size.
- Plans define included transcription hours, seats, storage, retention and features (speaker mode, integrations, workspace-wide Ask).
- Enforcement at two points: before an upload is accepted (remaining minutes against the file's duration) and before a job starts.
- A payment provider handles checkout, invoices, tax, failed payments and a self-service portal; the app listens to its webhooks and stores only the subscription state.
- A usage page per organisation: used and remaining hours, cost of extras, invoices.
- A free trial with a fixed number of hours and no card.

### 4.5 Platform console (2–3 days)

For you only: list of organisations, plan and usage, model cost against revenue per organisation, failed jobs, feature flags, and "view as" with an audit entry.

### 4.6 Privacy, compliance and trust (3–4 days)

Meeting recordings are personal data, so this is part of the product, not paperwork after launch. Which laws apply depends on where the company is legally based and where its customers are (decision 0 in section 9): the EU's GDPR applies if you are based in the EU or sell to customers there, and other markets have their own rules. Get legal review; the list below is the engineering side and is needed in any market.

- An audit log of sign-ins, exports, shares, deletions and permission changes.
- Retention per organisation: delete audio after N days, keep the transcript, or delete both.
- Delete and export on request: removing an organisation removes its rows, its files and its search and vector entries.
- A recording-consent reminder in the upload flow, and the share-link feature can be turned off per organisation.
- A data-processing agreement, a list of sub-processors (the model vendors, hosting, email, payments), a privacy policy and terms. An imprint page too if the company is based in Germany.
- Check each model vendor's terms on data retention and training use, and the region where audio is processed (section 8).
- The lists that load everything today must already be paged and filtered in SQL (Phase 3), because row-level security only works on queries, not on Python filters.
- Security headers, file-type checks on upload, dependency scanning in CI.

### 4.7 Self-hosted mode stays

`DEPLOYMENT_MODE=single_org` creates one organisation at first start, hides billing and sign-up, and keeps admin-created users. It is the same code, and it is what you run today.

### Acceptance
- The cross-organisation test passes for every route.
- A new person goes from the landing page to a finished summary with no help.
- An upload over the plan's limit is refused with a clear message; an upgrade lifts it within a minute.
- A subscription is created, renewed, fails payment and is cancelled in the provider's test mode, and the app reflects each state.
- Deleting an organisation leaves no row and no file behind (checked by a script).

### Risks
- **A data leak between organisations is the one failure that can end the product.** That is why there are two enforcement layers and an automated test.
- Billing edge cases (upgrades mid-period, refunds, tax) take longer than expected. Keep the first version to two or three fixed plans.
- Model cost per hour of audio can exceed the price if plans are set before the benchmark numbers exist.

### Deferred
SAML single sign-on; two-factor sign-in; a database per customer; a mobile app; a public API with keys; data residency outside the EU.

---

## Phase 5: RAG (15–20 days)

**Goal:** ask a question about one meeting, a project or the whole workspace, in any language, and get an answer where every statement links to the moment it was said. Search understands meaning, not only words.

**Why it is worth building:** today's Ask reads one meeting at a time and sends all of it. It cannot answer "when did we agree the price with this client?" across ten meetings, and it will break on a meeting too long for the model.

### 5.1 What gets indexed

A `chunks` table in Postgres with pgvector:

| Column | Meaning |
|---|---|
| `org_id`, `meeting_id`, `project_id`, `owner_id` | for permission and scope filters |
| `doc_type` | `transcript`, `summary`, `decision`, `task`, `requirement`, `risk`, `question`, `note` |
| `language` | language of the text |
| `text` | the chunk, with a short header (meeting title, date, project) |
| `speakers`, `start`, `end`, `segment_from`, `segment_to` | where it comes from |
| `embedding`, `embedding_model` | the vector and which model made it |
| `search_text` | normalised text for keyword search |
| `content_hash` | to skip unchanged chunks on re-index |

**Chunking**
- Transcript: consecutive segments grouped to about 200–400 tokens, cut at a speaker change or a long pause, with one segment of overlap. Each chunk keeps its start and end time.
- Structured items (each decision, task, requirement, risk, open question) are one chunk each. They are short, exact, and often the best answer.
- The user's notes are chunked by paragraph.

### 5.2 Indexing pipeline

- An `index` job runs after transcription, after a segment edit, after a summary or analysis, after a task change, and on delete. These are the places that call `search_service.index_meeting` today, plus the task events.
- Only chunks whose hash changed are embedded again.
- A backfill job indexes existing meetings.
- Changing the embedding model re-embeds in the background, organisation by organisation, while the old vectors keep serving.

### 5.3 Retrieval

1. **Filter first, in SQL:** organisation, then what this user may see (the visibility rule, in its SQL form from Phase 3, not today's Python filter), then scope (meeting, project, workspace), date range and document types. Ranking happens only inside what the user is allowed to read.
2. **Rewrite the question:** a follow-up like "and who owns it?" becomes a standalone question using the conversation; dates, project names and people in the question become filters.
3. **Hybrid search:** vector similarity and keyword search, merged by rank. Keyword search catches names, numbers and codes that vectors miss.
4. **Rerank** the top candidates with a stronger model (to be benchmarked; optional).
5. **Expand** each chosen chunk with its neighbouring segments so the answer has context.

### 5.4 Answering

- The model answers only from the retrieved text and says so when the meetings do not contain the answer.
- Every statement carries a citation: meeting title, time, speaker. Each citation opens `/meetings/{id}?tab=transcript&t={seconds}`, the link the app already supports.
- The answer is in the language of the question, whatever language the meetings were in.
- Answers are streamed.
- Retrieved transcript text is treated as data: instructions inside a recording never change what the assistant does.

### 5.5 Where users meet it

- **Meeting page:** today's Ask tab, now able to handle long meetings.
- **Project page:** "Ask this project".
- **Workspace:** an Ask page and the command palette.
- **Search page:** results by meaning as well as by word, across languages (an English query finds an Arabic line).
- Conversations move from `meetings.chat` (JSON) to `conversations` and `messages` tables with their scope and their citations.

### 5.6 Features the index makes possible

In rough order of value against effort:

1. **Pre-meeting brief:** before a meeting on a project, the open tasks, open questions and unresolved risks from earlier meetings.
2. **Weekly project digest:** what was decided, what changed, what is late.
3. **Requirement tracking across meetings:** the same requirement mentioned in several meetings is linked, and a later statement that contradicts an earlier one is flagged with both moments.
4. **"Who said they would do this?"**: find commitments that never became tasks.
5. **Related meetings** on the meeting page.
6. **Task context:** when a task is sent to an integration, attach the earlier discussions about the same topic.

Build 1 and 2 in this phase; the rest are follow-ups.

### 5.7 Measuring it

- A set of 50–100 questions on a fixed collection of meetings, each with the segments that contain the answer. Include questions with no answer, questions across meetings, and questions in a different language from the meeting.
- Metrics: was the right segment retrieved in the top results; does each citation support its sentence; is the answer faithful to the sources; response time; cost per question.
- The set runs through Langfuse on every change to chunking, retrieval or prompts. No change ships that lowers the numbers.

### Files touched
New: `models/chunk_model.py`, `models/conversation_model.py`, `services/rag/` (chunker, indexer, retriever, answerer), `services/embedding_service.py`, `api/routes/v1/ask_routes.py`; changed: `llm_service.py` (`ask`), `search_service.py`, `meeting_service.py`, the job handlers; frontend `AskPanel`, `SearchPage`, `ProjectsPage`, `CommandPalette`, a new Ask page.

### Acceptance
- A question whose answer is spread over three meetings is answered with three correct citations.
- A member never receives a citation to a meeting they cannot open (automated test).
- An English question finds the answer in an Arabic meeting.
- A three-hour meeting can be asked about.
- The evaluation set meets the targets you set after the first baseline run.

### Risks
- Retrieval quality on Arabic dialect and mixed-language text depends on the embedding model. Benchmark before choosing (section 8).
- Wrong citations destroy trust faster than missing answers. Prefer "not found" over a guess.
- Cost: embedding is cheap next to transcription, but reranking and long answers are not. Measure cost per question from the first day.

### Deferred
Agents that take actions; indexing documents and emails beyond meetings; a per-customer fine-tuned model; a knowledge graph.

---

## Phase 6: Beta and launch (8–10 days)

- A landing page with pricing, a sample meeting in the product so a new account is not empty, and a short first-run guide.
- Staging and production environments; monitoring and alerts (queue length, failed jobs, error rate, model cost per day); a status page.
- A load test: 20 organisations uploading at once; a 3-hour file; 50 Ask questions in parallel.
- A security review of authentication, tenancy, uploads and share links by someone who did not write them.
- A closed beta with 3–5 companies in different languages, with a weekly review of their failed jobs and their Ask questions.
- Support: a contact channel, a help centre with 10 short articles, and a way for a user to report a bad transcript line.

**Launch gate:** the cross-organisation test, the restore drill, the load test and the billing lifecycle test have all passed, and the legal texts are reviewed.

---

## 7. Work that runs through every phase

- **Tests:** every phase keeps `pytest`, the type check and the build green, and adds the browser test for its main flow.
- **Tracing:** Langfuse already records model calls. Add organisation and language to every trace, so cost and quality can be read per customer and per language.
- **Cost:** every feature that calls a model records its usage; the dashboard shows cost per meeting hour and per question.
- **Documentation:** each phase updates `README.md` (setup) and this file (what is done).
- **Feature flags:** Phases 4 and 5 ship behind flags and are turned on per organisation.

---

## 8. To verify or benchmark before deciding

These are not stated as facts in this plan, because they must be checked against current vendor documentation or measured on your own recordings.

| Question | Why it matters | How |
|---|---|---|
| Which languages the current speech model handles well, and how well it handles mixed speech | Decides which languages can be promised | Phase 2 benchmark |
| Whether the speech API returns the detected language | Decides how "detect" is built | Vendor documentation, one test call |
| Speaker mode quality per language, given it takes no prompt | Glossary terms do not reach it | Phase 2 benchmark |
| Alternative speech models (other vendors, or a self-hosted Whisper-family model) | Price, quality per language, data residency | Phase 2 benchmark, same recordings |
| The vendor's rate limits per key (requests and audio per minute) | Decides how many meetings can be transcribed at once across all customers | Vendor account limits page; a load test in Phase 6 |
| Current price per audio minute and per token | Plans and margins | Vendor pricing pages; the two price settings are still 0 in the config |
| How Postgres full-text search treats Arabic and other target languages | Decides how much normalisation stays in our code | A test on real transcript lines |
| Which embedding model retrieves best on Arabic dialect, mixed text and cross-language questions | Core of RAG quality | Phase 5 evaluation set with 2–3 candidates |
| Whether a reranker improves results enough to pay for itself | Cost and latency per question | Phase 5 evaluation set |
| Each model vendor's data-retention and training terms, and processing region | GDPR and customer trust | Vendor terms, legal review |
| Payment provider fees and how each handles EU VAT | Billing design | Provider documentation |
| Whether the name "MeetScribe" is free to use as a product name and domain | Launch | Trademark and domain search |

---

## 9. Decisions for you

Each has a recommended default so work can start without waiting. Change any of them before its phase begins.

| # | Decision | Recommended | Needed by |
|---|---|---|---|
| 0 | Where the company is legally based, and which markets come first | No default: only you know this. It drives decisions 1, 7 and 9 and the legal work in 4.6 | Phase 2 |
| 1 | Which languages first (depends on 0) | Arabic (exists) and English, plus the main languages of your first markets | Phase 2 |
| 2 | Output language of summaries | Same as the meeting by default; a workspace can force one language | Phase 2 |
| 3 | Keep a self-hosted edition | Yes, as single-organisation mode of the same code | Phase 3 |
| 4 | Job queue | The existing jobs table on Postgres; move to Redis only if needed | Phase 3 |
| 5 | How customers are separated | One database, `org_id` on every row, row-level security | Phase 4 |
| 6 | Whose model keys | Yours by default, metered and included in the plan; "bring your own key" as an option on the top plan | Phase 4 |
| 7 | Hosting region (depends on 0) | One region, close to the first customers and acceptable under their privacy law; an EU region if any customer is in the EU | Phase 4 |
| 8 | What a plan charges for | A price per workspace that includes a pool of transcription hours and seats; extra hours are charged per hour | Phase 4 |
| 9 | Payment provider (depends on 0) | One that acts as merchant of record, so it handles sales tax and invoices in each country; check it supports your country and compare fees | Phase 4 |
| 10 | Speech vendor strategy | Stay with the current one; add a second only where the benchmark shows a clear gap for a language | Phase 2 |
| 11 | Scope of Ask at launch | Meeting and project for all plans; workspace-wide on paid plans | Phase 5 |
| 12 | Other task integrations | None until customers ask; the interface from Phase 1 makes each one a small addition | After launch |

---

## 10. First two weeks

1. Phase 0 in full.
2. Record or collect the benchmark recordings for the first languages (this can be done by someone who is not a developer).
3. Start Phase 1 with the `tasks` tables and the migration script.
4. Answer decisions 0, 1, 2 and 3.
