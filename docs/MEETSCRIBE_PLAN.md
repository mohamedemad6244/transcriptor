# MeetScribe: plan (Dec 3, 2026)

Working copy of the full PDF plan, so we can continue from it. Facts about competitors and prices were checked online on Dec 3, 2026. Prices change, so recheck before publishing. Numbers marked (est.) are estimates, not measured.

## 1. Vision and edge
- **One line:** the most accurate notetaker for Egyptian Arabic and bilingual meetings, and the one that turns them into decisions, tasks with owners, open questions, requirement gaps, and answers across a whole project.
- **Edge = Arabic transcription quality.** If the words are wrong, tasks, decisions and Ask are wrong. Competitors list "Arabic" but few publish accuracy on Egyptian dialect mixed with English. We measure and publish.
- **Buyer:** project managers and delivery heads at Egyptian software houses, agencies, Odoo partners. Economic buyer: delivery manager / CTO.
- **Warning:** Arabic-first rivals exist (Echo, Maglis, Notah, MeetriX, Munsit). "Supports Arabic" is not a moat. Proven dialect quality + PM workflow + Odoo + project Ask can be.

## 2. Current MVP vs target
| Area | Today | Target |
|---|---|---|
| Transcription | one engine, chunking, retries, diarization | engine bake-off, provider interface, glossary, dialect-preserving correction, confidence marks, published accuracy |
| Analysis | summary, notes, gaps, tasks | + decisions, open questions, verify pass (quote + timestamp per item) |
| Odoo | API key, dashboard, assign tasks | review-then-push, idempotent, project mapping, links, undo list, JSON-2 + XML-RPC |
| Data | SQLite | Postgres, workspaces, projects, tenant isolation, audit log |
| Jobs | request-time | queue + workers, resumable steps, cost per meeting |
| Cross-meeting | none | Projects + vector index + Ask with citations |
| UI | modern English UI, dark mode | outcome-first meeting page, tasks board, project home, Ask, digest, onboarding sample |

## 3. Arabic quality stack (the edge)
1. **Engine bake-off** on 10 to 20 consented Egyptian meetings: OpenAI current transcription model, ElevenLabs Scribe v3, Deepgram Nova-3, Munsit, Speechmatics, Soniox.
2. **Pre-processing:** denoise, normalise loudness, mono 16 kHz, split at silences.
3. **Company glossary** (names, products, English terms): hints to engines + enforced in a correction pass.
4. **Dialect-preserving LLM correction:** fix errors using context, never rewrite into formal Arabic. Log every change.
5. **Two-engine disagreement check:** cheap second engine, disagreements marked low confidence in the UI.
6. **Fix-and-learn:** user corrections feed the glossary and a private test set.
7. **Published accuracy page** with method and numbers.

Measure: hand-corrected transcripts (dialect kept), CER and WER, plus a separate count for English terms and names. Do not claim a number before measuring. Vendor benchmark numbers come from clean speech, not noisy meetings.

## 4. Features
| Feature | Priority |
|---|---|
| Decision log (quote, speaker, timestamp) | MVP |
| Tasks with owners and due dates, flags for no owner / no date | MVP |
| Open questions carried into next meeting | MVP |
| Requirement gap detector (missing / ambiguous / conflicting) | MVP |
| Odoo review-then-push | MVP |
| Speaker labels + rename | MVP |
| Arabic / English / both toggle | MVP |
| Arabic quality stack | MVP |
| Projects + Ask (RAG) | MVP-lite, V1 full |
| Follow-up draft (approval required, never auto-sent) | V1 |
| Task follow-through from Odoo | V2 |
| Meeting health (talk time, no-decision meetings) | V2 |
| Jira / ClickUp / calendar | V2 |
| Live capture / meeting bot | V2+ |

Not now: Zoom/Meet/Teams bot, sales coaching, training our own speech model.

## 5. Architecture
```mermaid
flowchart LR
  subgraph Clients
    W[Web app: React + Vite + Tailwind]
  end
  subgraph Backend[FastAPI, MVC + services]
    API[API + SSE] --> SVC[Services]
    AUTH[Auth + tenants]
  end
  subgraph Workers
    AW[Audio: ffmpeg] --> SW[STT: engines, diarize, stitch] --> AIW[AI: correct, extract, verify] --> IW[Index + Odoo push]
  end
  subgraph Data
    PG[(Postgres)]
    VEC[(pgvector)]
    OBJ[(Object storage)]
    RD[(Redis queue)]
  end
  W --> API
  SVC --> RD --> AW
  SVC --> PG
  IW --> VEC
  AW --> OBJ
  SW --> STT[STT engines]
  AIW --> LLM[LLM]
  IW --> EMB[Embedding + rerank]
  IW --> ODOO[Odoo]
  Workers -.-> LF[Langfuse]
```

### Processing pipeline
```mermaid
flowchart LR
  U[1 Upload] --> P[2 Audio prep] --> T[3 STT per part] --> S[4 Stitch] --> C[5 Correct] --> X[6 Extract] --> V[7 Verify] --> I[8 Index]
```
Job states: QUEUED, PREPARING, TRANSCRIBING, ANALYSING, INDEXING, READY (FAILED_PART retryable per chunk). Each step stores its output and is idempotent. Progress goes to the UI over SSE.

### Odoo push
```mermaid
sequenceDiagram
  participant PM as PM (UI)
  participant API
  participant W as Worker
  participant O as Odoo
  participant A as Audit log
  PM->>API: review tasks, pick project, map owners
  API->>W: enqueue push (idempotency key)
  W->>O: resolve users + project (read)
  O-->>W: ids or "user not found"
  W->>O: create project.task per task
  O-->>W: task ids + urls
  W->>A: write result
  API-->>PM: links, failures, undo list
```
Rules: nothing is sent before review; missing owners stay unassigned and flagged; repeat click never duplicates. Support Odoo JSON-2 (19) and keep XML-RPC/JSON-RPC for 17 and 18.

### Data model
```mermaid
erDiagram
  WORKSPACE ||--o{ USER : has
  WORKSPACE ||--o{ PROJECT : has
  WORKSPACE ||--o{ INTEGRATION : has
  PROJECT ||--o{ MEETING : has
  MEETING ||--o{ SPEAKER : has
  MEETING ||--o{ SEGMENT : has
  SEGMENT ||--o{ DECISION : proves
  SEGMENT ||--o{ TASK : proves
  SEGMENT ||--o{ QUESTION_GAP : proves
  MEETING ||--o{ CHUNK : indexed_as
  PROJECT ||--o{ CONVERSATION : has
  CONVERSATION ||--o{ MESSAGE : has
  WORKSPACE ||--o{ GLOSSARY_TERM : has
```
Every Decision / Task / Question-Gap points to the Segment that proves it. Chunks carry workspace_id, project_id, meeting_id, speaker, start_s, end_s, language, type.

### Core endpoints
- `POST /projects`, `GET /projects/:id`
- `POST /projects/:id/meetings` (upload), `GET /meetings/:id/events` (SSE)
- `GET /meetings/:id`, `PATCH /segments/:id` (fix words, feeds glossary)
- `POST /meetings/:id/speakers/:sid/rename`
- `POST /meetings/:id/odoo/push` (idempotency key header)
- `POST /projects/:id/ask`
- `GET/PUT /glossary`, `GET /usage`

### Security
Project and workspace filter inside every query (including vector search). Encrypt Odoo and provider keys at rest, never log them. Roles: admin, manager, member. Audio retention default 30 days, delete-on-request removes audio, transcript, vectors, traces. Check each engine's terms about training on audio.

## 6. RAG: ask across all meetings of a project
- **Index** after each meeting (and after fixes): chunk by speaker turns, 300 to 500 tokens with overlap. Also index decisions, tasks, questions, gaps as small chunks.
- **Embed + store** in pgvector with metadata.
- **Retrieve:** filter by project_id always, hybrid (dense + keyword/sparse), rerank top 30 to 8.
- **Answer:** LLM answers only from retrieved chunks, cites meeting + time + speaker, says "not found" when evidence is weak. Every sentence maps to a chunk or is dropped.
- **Embedding model:** candidates BGE-M3 (100+ languages, strong Arabic coverage per model listing, dense + sparse + multi-vector, 8192 ctx, open weights, reranker bge-reranker-v2-m3) vs OpenAI text-embedding-3-small ($0.02 per 1M tokens, 1536 dims). Keep behind an interface. Build a 30 to 50 question Arabic/English retrieval test, ship the winner. My expectation (not measured): BGE-M3 wins on Arabic and names.
- **Vector DB:** pgvector first (already Postgres, under ~1M vectors, SQL filtering). Qdrant later if filtering, hybrid, quantization or scale need it.
- **Evals:** hit rate (right chunk in top 8), citation accuracy, "not found" correctness, cross-language (English question finds Arabic chunk).
- **UI:** project Ask panel with citation chips that open the transcript at that second, scope filters (dates, speaker, meeting), suggested questions, "create task from answer".

## 7. UI screens
Library, New meeting (upload/record + consent), Meeting detail (outcome tabs, audio synced to transcript, speaker rename, AR/EN toggle), Tasks board (review + Odoo push, flags), Gaps, Project home, Project Ask, Weekly digest, Settings (Odoo, glossary, team, retention), Onboarding with a sample meeting. Principles: outcome first, every claim has a source, review before action, skeleton loaders, RTL only inside Arabic text.

## 8. Pricing (proposal, to validate)
Engine cost per audio hour (list): nutq $0.15, OpenAI gpt-4o-mini-transcribe $0.18, ElevenLabs Scribe $0.20, Deepgram Nova-3 about $0.26, gpt-4o-transcribe $0.36 (deprecated, shutdown Feb 26, 2027; gpt-transcribe listed at $0.0045/min), Google Chirp 3 about $0.96. Plan on about $0.60 to $1.00 per meeting-hour all-in (est.).

Competitors (USD per user/month): Otter Pro $16.99 monthly; Fireflies Pro $18 / $10 annual, Business $29 / $19; Fathom Team $19 / $15 annual; tl;dv Pro $29 / $18 annual; Read Pro $19.75 / $15 annual. Echo free 30 min/month (paid price not read). Maglis custom quote only. Munsit "from $8/month".

| Plan | Monthly | Yearly (per month) | Includes |
|---|---|---|---|
| Free | $0 | $0 | 3 meetings/month, 45 min each, quality stack, summary, decisions, tasks, 5 Ask questions |
| Pro | $12 | $9 | 8 h/month, glossary, fix-and-learn, 3 projects with Ask, Odoo push for 1 project |
| Team | $19 per seat (3 min) | $15 | 20 h per seat pooled, unlimited projects + Ask, roles, digest, unlimited Odoo projects |
| Business | custom | custom | SSO, audit log, data residency/self-host, SLA |
| Extra hours | $1.50 per hour | | |

Margin watch: Team at full use can be negative. Track usage per seat from day one and adjust hours or price after measuring real cost.

## 9. Business case
- ROI (assumptions to validate with pilot PMs): 45 min per meeting writing minutes + tasks today vs 10 min with MeetScribe, 4 meetings/week = about 10 hours saved per PM per month vs a $15 to $19 seat.
- Revenue scenarios at month 12 (illustrative): conservative 30 seats about $4.7k ARR; base 120 seats about $20k ARR; ambitious 400 seats about $72k ARR.
- Funnel (guess): 80 outreach/month, 20% demo, 50% pilot, 30% pay.
- Moat: measured dialect quality + private test set, per-team glossaries, project memory, Odoo depth, Odoo partner channel.
- Channels: LinkedIn demo clips, direct outreach with "I will process one real meeting free", Odoo community/partners (revenue share), universities.

## 10. Roadmap
- **Phase 0 (weeks 1-2):** consented test set, eval script (CER/WER, task precision/recall), engine bake-off, provider interface, embedding bake-off, glossary + correction prototype, finish the 35-min diarization test. Exit: accuracy numbers, chosen engines, cost per meeting-hour.
- **Phase 1 (weeks 3-6):** new UI (meeting detail, tasks board, gaps), verify step, Odoo review-then-push, Postgres + queue + tenants, sample meeting, RAG v1 (projects, indexing, pgvector, basic Ask with citations). Exit: 3 design partners.
- **Phase 2 (weeks 7-10):** fix-and-learn, confidence marks, two-engine check, RAG v2 (hybrid, reranker, contradictions, saved answers, answer-to-task, retrieval evals in CI), carry-over, follow-up drafts, PDF export, billing, accuracy page. Exit: first paying team.
- **Phase 3 (months 3-5):** Odoo follow-through, digest, Jira/ClickUp, calendar, landing page, partner program. Exit: 10 paying teams.
- **Phase 4 (6+):** Gulf dialects, SSO/audit, on-prem, bot if demanded.

Metrics: upload-to-results under 10 min for 35 min audio; tasks accepted without edit above 70%; CER measured then falling; Ask correct citation above 85%; 1 paid team by day 60, 10 by month 5.

## 11. Risks
Dialect accuracy (eval first, glossary, provider interface); Arabic-first rivals (compete on workflow, Odoo, proof); STT model deprecation Feb 2027 (abstraction + regression eval); wrong tasks in a client's Odoo (review step, quotes, verify pass, undo); privacy and consent (consent checkbox, encryption, retention, get legal advice on Egypt's data protection law, not verified here); RAG wrong answers (citations, not-found state, evals, isolation); cost growth (Langfuse cost tracking, caps); employer conflict (check TecSee contract/IP, do not use company data without written OK); bandwidth; name MeetScribe not checked for trademark/domain.

## 12. Start tomorrow
1. Check the name (domain, trademark, app stores).
2. Collect 5 consented Egyptian meetings and run them through the current build. Note what breaks.
3. Phase 0 first: eval script + provider interface + engine bake-off (UI polish on wrong words does not sell).
4. Write 10 PM names to message, send 3 this week.
5. Push the latest MVP, then update section 2 of this file.

## Sources (checked Dec 3, 2026)
- https://otter.ai/pricing , https://otter.ai/start-for-free
- https://guide.fireflies.ai/articles/3734844560-learn-about-the-fireflies-pricing-plans
- https://www.fathom.ai/pricing , https://tldv.io/blog/tldv-vs-fireflies/
- https://support.read.ai/hc/en-us/articles/57202000020115-How-much-do-Read-s-plans-cost-and-what-does-each-include
- https://www.meetwithecho.ai/compare/ , https://www.meetwithecho.ai/blog/otter-alternative-for-arabic
- https://www.maglis.ai/pricing , https://www.notah.ai/ , https://meetrix.lisan.com/features/arabic-transcription/
- https://www.munsit.com/blog/best-arabic-speech-to-text
- https://nutq.dev/blog/best-arabic-speech-to-text-api-2026 , https://elevenlabs.io/pricing/api , https://broadrouter.com/data/speech-to-text-api-prices/
- https://models.litellm.ai/models/gpt-4o-transcribe , https://developers.openai.com/api/docs/models/gpt-4o-transcribe-diarize
- https://www.odoo.com/documentation/19.0/developer/reference/external_api.html , https://github.com/OCA/odoorpc/issues/101
- https://thalam.ai/models/baai/bge-m3 , https://developers.openai.com/api/docs/models/text-embedding-3-small , https://qdrant.tech/blog/pgvector-tradeoffs
- Market size (estimates differ 5x): https://www.globalinforesearch.com/reports/3485607/ai-meeting-transcription , https://hub.claight.com/statistics/ai-meeting-assistant-market
