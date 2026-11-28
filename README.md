# Arabic Meeting Transcriptor (v3)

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
frontend/src/
  components/{layout,ui,meeting,tasks}  hooks/useApi.ts
  pages/{Meetings,Meeting,Tasks,Settings,Users,Login}  services/api.ts  types/
```

## Setup (Windows PowerShell, run each line on its own)

ffmpeg is needed for big files and videos (it strips the video track and splits the audio):

```powershell
winget install Gyan.FFmpeg
```

Close and reopen PowerShell, then check `ffmpeg -version`.

Backend:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r app/requirements.txt
cd ..
```

Copy `backend/app/.env.example` to `backend/app/.env` and fill it in (OpenAI key is required;
Odoo and Langfuse are optional - Odoo can also be set later from the Settings page).
Keep `.env` private: never send keys in chat and never commit it (`.gitignore` blocks it).

```powershell
cd backend
uvicorn app.main:app --reload
```

Backend runs on http://localhost:8000 (docs at /docs).

Frontend, in a second PowerShell window:

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

Open http://localhost:3000 and sign in with `admin` / `admin123`, then change the password and
create your team's users.

Tests (no API key needed, OpenAI and Odoo are mocked):

```powershell
cd backend
pytest app/test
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
