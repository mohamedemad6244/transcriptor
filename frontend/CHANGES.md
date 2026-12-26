# Changes in version 4 (26 December 2026)

A redesign of the pages inside the app, and a form for people who want a demo or a plan. No package changed. One new address is needed in the backend, only for the form.

| Page | What is new |
|---|---|
| All pages | Gradient background, new dropdowns with search, smaller number cards, icons and short texts at the top |
| Today | Smaller falcon and cards. "What needs you" says what to do next. State of the tasks, open tasks by person, meetings over 8 weeks |
| Meetings | Numbers on top, months, filters as small buttons, an "Add a recording" card |
| One meeting | Opens on the summary. Tasks are grouped, with small owner and date buttons. The side shows "At a glance" or the transcript. Task moments are marked on the player |
| Tasks | Choose a meeting on the side and see only its tasks. Group by state, person, meeting or date. List or board. Set the owner or date of many tasks at once |
| Projects | Progress, health and people on each card. Meetings without a project can be moved into one from here. Each project has an overview |
| Ask | A real conversation, with ready questions from the person's own meetings and questions to continue with |
| Reports and insights (was Weekly summary) | 7, 30 or 90 days, or own dates, compared with the period before. Overview, people, projects and decisions |
| Team | People as cards with their open tasks. Departments as nests. A table of who can do what |
| Settings | Grouped menu, light and dark as pictures |
| `/contact` and landing page | The interest form: demo, plan or question |

## A fix that changes numbers

A deadline like "today" was counted as if it had no date in the past. Now the app reads it from the day of the meeting: "today" said on 1 December is 1 December. **Expect more late tasks than before.** The original words stay visible when you point at the date, and the saved task does not change until someone edits the date. Unclear words ("soon") are left as they are. The rules and tests are in `src/app/insight.js` and `tests/insight.test.js`. The day of the meeting is `created_at`, so a recording uploaded days later gives a later date.

## New files

`src/app/insight.js`, `src/app/dates.js`, `src/ui/Select.jsx`, `src/ui/charts.jsx`, `src/styles/look.css`, `src/interest/`, `src/pages/TaskList.jsx`, `BulkDialog.jsx`, `Chat.jsx`, `Insights.jsx`, `Contact.jsx`, `src/pages/meeting/Glance.jsx`, `tests/insight.test.js`.

## Good to know

- The numbers on Today, Meetings, Projects and Reports read the newest 200 meetings. That is the most the API gives in one page.
- Questions on the Ask page stay until the page is closed. The API answers each question alone and does not remember the one before.
- "Set owner or date" saves tasks one after the other, because the API has no request for many tasks.

# Changes in version 3 (23 December 2026)

The new look. No endpoint, address or package changed.

- Today: a living falcon. It becomes more complete as more open tasks are ready. Point at a number and the feathers write it.
- Changing page: feathers gather in the middle, open, and the new page appears behind them.
- Boxes: a light on the edge follows the pointer, and a small wing on the corner opens.
- Preparing a meeting: a sound wave of feathers that becomes lines of writing, using the real progress.
- Sent to Odoo: the feathers become a check mark.
- Sign in: the falcon, as on the landing page.
- Small things: numbers count up, the menu light slides, progress bars flow, waiting shows three feathers.
- Every person can stop it: their menu, or Settings, My account.

New files: `src/styles/lively.css`, `src/app/lively.js`, `src/app/Passage.jsx`, `src/feathers/passage.js`, `src/feathers/Feathers.jsx`, `src/pages/Hero.jsx`, `design/MOVEMENT.md`.

# Changes in version 2 (23 December 2026)

| Reported problem | What changed |
|---|---|
| Connecting Google, Microsoft or Zoom does not finish | Added `public/platform-callback.html`, the address the backend already uses. |
| A normal member sees admin menus and buttons | They are hidden now. The rules are in `src/app/can.js`; the permission names there still need to be replaced with the real ones. |
| Newer packages than the repo | Moved down to Vite 6 and react-router-dom 7. |
| No tests | 10 tests: every endpoint, every text in both languages, and who sees what. |
| Different saved names | All names are in `src/app/saved.js`. Write the old names there once and people keep their session and language. |
| No calendar page | Added `/calendar`. |
| No print page | Added `/meetings/:id/print`, also for saving as PDF. |

Also fixed: after signing out, the next person starts on Today and not on the page the last person had open.

Not in this version: `/gaps`, blocking a person, and the SaaS pages (confirm email, invitations, plan and usage, billing, operator area). The SaaS pages wait for their endpoints.
