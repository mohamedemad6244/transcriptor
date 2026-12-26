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
