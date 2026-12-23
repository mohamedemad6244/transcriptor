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
