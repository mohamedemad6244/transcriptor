# Backend (FastAPI)

Run from this folder: `uvicorn app.main:app --reload` (http://localhost:8000/docs).
Config: `app/.env` (copy `app/.env.example`). Tests: `pytest app/test`.
Database: SQLite through SQLAlchemy (models in `app/models`, repositories in `app/repositories`).
New columns from v3 are added automatically at startup (see `MIGRATIONS` in `app/database/db.py`).

## Endpoints

| Method | Path | Auth | What |
|---|---|---|---|
| POST | /auth/login | - | username + password -> token |
| GET | /auth/me | any | current user |
| PUT | /auth/me/password | any | change own password |
| GET/POST | /auth/users | admin | list / create users |
| PUT/DELETE | /auth/users/{id} | admin | update role/active/password, delete |
| POST | /meetings | any | upload audio/video (form: file, optional context) |
| GET | /meetings | any | list |
| GET | /meetings/{id} | any | details, segments (+ English), summary, analysis, notes, chat, assignments |
| DELETE | /meetings/{id} | any | delete with its files |
| GET | /meetings/{id}/media | any (or ?token=) | original file (range requests, for the player) |
| PUT | /meetings/{id}/notes | any | save notes |
| POST | /meetings/{id}/summary | any | generate summary |
| POST | /meetings/{id}/analysis | any | requirements gap analysis |
| POST | /meetings/{id}/translate | any | translate transcript to English (background) |
| POST | /meetings/{id}/ask | any | question over the transcript |
| DELETE | /meetings/{id}/chat | any | clear Q&A history |
| GET | /meetings/{id}/export?format=md\|txt | any | export |
| GET/PUT | /odoo/settings | admin | Odoo connection (API key write-only) |
| POST | /odoo/test | manager+ | test the Odoo connection |
| GET | /odoo/projects, /odoo/users | manager+ | lists for the assign dialog |
| POST | /odoo/assign/{meeting_id} | manager+ | create Odoo tasks from action items |
| DELETE | /odoo/assign/{meeting_id}?task=... | manager+ | remove an assignment |
| GET | /dashboard/tasks | any | action items across meetings with assignment state |

Roles: member, manager (assigns to Odoo), admin (users + Odoo settings).
Layers: routes -> controllers -> services -> repositories -> models. All text file IO uses `encoding="utf-8"`.
Observability: with `LANGFUSE_PUBLIC_KEY`/`LANGFUSE_SECRET_KEY` set, every AI call is traced in Langfuse; without them the app runs exactly the same.
