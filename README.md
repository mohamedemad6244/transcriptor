# Arabic Meeting Transcriptor (v3)

For personal Google and Outlook calendar connections and private MinIO storage, see the [no-bot setup guide](docs/NO_BOT_SETUP.md). Recording imports from Google Meet, Teams and Zoom were removed: meetings are added by uploading a file.

تفريغ اجتماعات المتطلبات وتخطيط المشاريع بالعربي (لهجة مصرية + مصطلحات إنجليزي) لمدير المشروع.

Upload or record a meeting, get a timed transcript (Arabic + English translation), an LLM summary,
a requirements gap analysis (missing / unclear / conflicting, open questions, decisions, action
items with owners), Q&A over the transcript, your own notes, and Markdown / text export.
Sign-in with roles (admin / manager / member), an English tasks dashboard that assigns action
items straight into Odoo projects, and Langfuse observability for every AI call.

Stack: FastAPI + SQLAlchemy (SQLite), React 19 + Vite + Tailwind v4 + react-query, OpenAI,
Odoo XML-RPC, Langfuse.

## What's new in v3

- **Login & roles.** Users sign in; roles are admin (users + Odoo settings), manager (assigns
  tasks to Odoo), member (meetings only). First run creates `admin` / `admin123` from `.env` -
  change it and create real users from the "المستخدمين" page.
- **English + Arabic transcript.** "ترجم للإنجليزي" on the transcript tab translates the whole
  meeting in the background; toggle العربية / English / الاتنين.
- **Odoo task assignment.** Admin saves the Odoo URL/database/user/API key in "الإعدادات".
  The English "Tasks" dashboard lists every action item from every meeting summary and assigns
  selected tasks to an Odoo project with an assignee and deadline.
- **Langfuse observability.** Set `LANGFUSE_PUBLIC_KEY` / `LANGFUSE_SECRET_KEY` in `.env` and
  every transcription, summary, analysis, translation and Q&A call is traced.

## Structure

```
backend/app/
  api/routes/v1/          meeting, auth, odoo routes
  controllers/            request handling
  services/               audio, transcription, llm, export, odoo, observability, meeting
  repositories/           DB access (SQLAlchemy)
  models/ schemas/ core/ database/ utils/ test/
frontend/                the Dawwin app (React, JavaScript). Its own guide: frontend/START-HERE.md
  src/api/                  every request (index.js) and how each answer is read (shapes.js)
  src/app/                  shell, session, who sees what (can.js), saved names (saved.js)
  src/pages/ src/landing/   the screens and the landing page
  src/copy/app.js           every text, Arabic and English
  tests/                    npm test
```

## Setup (Windows PowerShell, run each line on its own)

**Python:** install it from python.org (tick "Add python.exe to PATH" and "py launcher"), or
`winget install -e --id Python.Python.3.12`. The Microsoft Store Python cannot run pip inside a
virtual environment ("The file cannot be accessed by the system").

**ffmpeg** is required: it splits the audio at pauses so every transcript line has its own time,
handles big files, and strips the video track. Without it the whole file is sent as one piece.

```powershell
winget install Gyan.FFmpeg
```

Then close the whole editor (VS Code, Antigravity, ...) and open it again, not just a new
terminal tab, and check `ffmpeg -version`. (The backend also finds a winget-installed ffmpeg
on its own if the terminal still has the old PATH.)

Backend (type commands in lowercase if your terminal drops capital letters, PowerShell does
not care about case):

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\scripts\activate.ps1
python -m pip install -r app\requirements.txt
```

If `activate.ps1` is blocked: `set-executionpolicy -scope currentuser remotesigned`.

Copy `backend/app/.env.example` to `backend/app/.env` and fill it in (OpenAI key is required;
Odoo and Langfuse are optional - Odoo can also be set later from the Settings page).
Keep `.env` private: never send keys in chat and never commit it (`.gitignore` blocks it).
For a real deployment set `APP_ENV=production`: the backend then refuses to start while
`JWT_SECRET` or `ADMIN_PASSWORD` still have their default values.

```powershell
python -m uvicorn app.main:app --reload
```

Backend runs on http://localhost:8000 (docs at /docs). Meetings that were being transcribed
when the server stopped are marked failed at the next start; press Retry on them.

Frontend, in a second PowerShell window:

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

`npm run demo` starts the same app with made-up data and no backend.

Open http://localhost:3100, choose Sign in, and sign in with `admin` / `admin123`, then change the password and
create your team's users.

Tests (no API key needed; OpenAI, Odoo and Langfuse are mocked or switched off):

```powershell
cd backend
python -m pytest app/test
```

## Update the existing repo (from the repo root)

```powershell
git status
git add -A
git commit -m "v3: login + roles, Odoo task assignment, bilingual transcript, Langfuse"
git push
```

## How it works

1. `POST /meetings` saves the file and returns at once. A background task does the rest.
2. ffmpeg removes video (`-vn`) and splits the audio into pieces of `CHUNK_SECONDS` (60 by default), mono 16 kHz mp3.
3. Pieces go to `/v1/audio/transcriptions` (`TRANSCRIBE_MODEL`, default `gpt-transcribe`) in a thread pool. Each piece gives a time-stamped segment.
4. The UI polls until the status is `done`. Clicking a timestamp seeks the player.
5. Summary, gap analysis, translation and Q&A call the Responses API (`LLM_MODEL`, default `gpt-6.2-sol`) on the transcript. With Langfuse keys set, every call shows up as a trace in Langfuse.
6. "Assign to Odoo" creates `project.task` records over Odoo's XML-RPC API with the chosen project, assignee and deadline.

## Roles

| | member | manager | admin |
|---|---|---|---|
| Meetings (upload, transcript, summary, translate, export) | ✓ | ✓ | ✓ |
| Tasks dashboard | view | assign | assign |
| Odoo settings | | | ✓ |
| Users | | | ✓ |

## Limits

- Time stamps are per piece (about 60 s), so a cut can fall mid-sentence.
- Without ffmpeg only files up to 24 MB work, and only audio-compatible formats.
- Summary and analysis come from the transcript. Review before treating anything as a decision or task.
- The Odoo API key is stored in the local SQLite database; keep the machine and `.env` private.
- Check accuracy on a real Egyptian meeting before relying on it.

## Frontend routes

The app uses real URLs (`/meetings/:id?tab=summary&t=83`, `/tasks`, `/share/:token`, ...), so
refresh and the back button work and links can be shared. `npm run dev` handles this already.
If you serve the built `frontend/dist` from another web server, send unknown paths to
`index.html` (nginx: `try_files $uri /index.html;`).

UI language: the language button in the sidebar switches English/Arabic (and the page direction).
Every text lives in `frontend/src/copy/app.js` as `key: [Arabic, English]`.

## Background work and access

- **Transcription queue.** Uploads and retries are stored as jobs in the database and processed
  by a worker thread inside the backend (no extra process to run). If the backend stops in the
  middle, the job is picked up again at the next start; after 3 interrupted attempts it is marked
  failed with a Retry button.
- **Who sees which meeting.** `MEETING_VISIBILITY=all`: everyone signed in sees every
  meeting. `MEETING_VISIBILITY=own` (default): members only see meetings they uploaded; admins and managers
  see everything. Share links can only be created by admins and managers.
- **Frontend tests:** `cd frontend` then `npm test`.

## Passwords

- **Change your own password:** click your name at the bottom of the sidebar ("My account").
- **Reset someone else's password (admin):** Users page, key icon on their row. They get a new
  temporary password (shown once, with a ready-to-send message) and must choose their own at login.
- **Locked out (e.g. the admin forgot their password):** on the server, in the `backend` folder:
  `python -m app.reset_password admin` prints a temporary password (`--list` shows all usernames).
