# Arabic Meeting Transcriptor

Arabic (Egyptian dialect + English terms) transcription for recorded meetings.
Upload a file or record from the browser, get the transcript back.

Stack: FastAPI backend, React (Vite) frontend, OpenAI `gpt-transcribe`.
Not in this version: speaker labels (pyannote), summary and action items, meeting bot.

## Push this to GitHub

Windows PowerShell (run each line on its own, from the project folder):

```powershell
git init -b main
git add .
git commit -m "Arabic transcription v1"
git remote add origin https://github.com/mohamedemad6244/transcriptor.git
git push -u origin main
```

macOS / Linux: the same commands work.

## Run (Windows PowerShell)

```powershell
Copy-Item .env.example .env      # then open .env and put your own OPENAI_API_KEY (never commit it)

cd backend
python -m venv .venv
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload     # http://localhost:8000
```

Open a second PowerShell window:

```powershell
cd frontend
npm install
npm run dev                       # http://localhost:5173
```

Tests (no API key needed): `cd backend`, activate the venv, then `pytest`.

### ffmpeg on Windows (only for recordings over 24 MB)

```powershell
winget install Gyan.FFmpeg
```

Then close and reopen PowerShell so `ffmpeg` is on PATH. Check with `ffmpeg -version`.

### macOS / Linux

```bash
cp .env.example .env
cd backend && python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt && uvicorn app.main:app --reload
# second terminal: cd frontend && npm install && npm run dev
```

## How it works

1. `POST /api/meetings` receives the audio (flac, mp3, mp4, mpeg, mpga, m4a, ogg, wav, webm).
2. Saved under `backend/data/<id>/audio.*` with `meta.json`.
3. If larger than 24 MB (API limit is 25 MB), ffmpeg splits it into 10 minute mono mp3 pieces. Needs ffmpeg installed.
4. Each piece goes to `/v1/audio/transcriptions` with model `gpt-transcribe`, language hints `ar` + `en`, and an Egyptian-dialect prompt.
5. Pieces are joined into `transcript.txt`. Also `GET /api/meetings`, `GET /api/meetings/{id}`, `GET /api/meetings/{id}/transcript.txt`.

Change the model with `TRANSCRIBE_MODEL` in `.env`.

## Before claiming accuracy

Test on a short real Egyptian Arabic + English recording and keep the failure cases.
