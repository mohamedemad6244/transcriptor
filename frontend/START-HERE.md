# Dawwin frontend

The whole app in React: landing page, sign up, and every page inside.
Arabic and English, right to left and left to right, light and dark, phone and desktop.

## 1. See it now, without a backend

You need Node.js 22 or newer.

```bash
npm install
npm run demo
```

Open http://localhost:3100/login and use any name and any password.
The demo uses invented data and forgets everything when you reload.
Use the name `member` to see the app as someone who is not an admin.

## 2. Run it with your backend

Start your backend on port 8000, then:

```bash
npm run dev
```

If the backend runs somewhere else, copy `.env.example` to `.env.local` and change `API_TARGET`.

## 3. The pages

| Page | Address | File in `src/pages` |
|---|---|---|
| Landing page and sign up | `/`, `/signup` | `Welcome.jsx`, `../landing` |
| Sign in, forgot password, first password | `/login`, `/forgot-password`, `/new-password` | `SignIn.jsx`, `ForgotPassword.jsx`, `NewPassword.jsx` |
| Today | `/today` | `Today.jsx` |
| Meetings | `/meetings` | `Meetings.jsx` |
| New meeting (file or connected app) | `/meetings/new` | `NewMeeting.jsx` |
| One meeting: preparing, failed, results | `/meetings/:id` | `meeting/` |
| Review and send to Odoo | `/send` | `SendTasks.jsx` |
| Calendar | `/calendar` | `Calendar.jsx` |
| Print or save as PDF | `/meetings/:id/print` | `PrintMeeting.jsx` |
| Tasks | `/tasks` | `Tasks.jsx` |
| Projects and one project | `/projects`, `/projects/:id` | `Projects.jsx`, `Project.jsx` |
| Ask and search | `/ask`, `/search` | `Ask.jsx` |
| Interest form (demo, plan, question) | `/contact`, and on the landing page | `Contact.jsx`, `../interest` |
| Reports and insights | `/week` | `Week.jsx` |
| Team: people, departments, roles | `/team/...` | `team/` |
| Settings: account, workspace, Odoo, apps, glossary, system | `/settings/...` | `settings/` |
| Shared meeting, no sign in | `/share/:token` | `SharedMeeting.jsx` |

## 4. Where things are

| Folder | What is in it |
|---|---|
| `src/api` | Every request (`index.js`), how answers are read (`shapes.js`), demo data (`demo.js`) |
| `src/app` | Page addresses, menu, sign in state, language and theme |
| `src/app/can.js` | What each role may see |
| `src/app/saved.js` | Names the browser uses to keep the session, language and theme |
| `tests` | Run with `npm test` |
| `src/ui` | Buttons, fields, dialogs, tabs and icons |
| `src/app/insight.js` | What late, ready and "needs you" mean, and how "today" becomes a date |
| `src/ui/charts.jsx` | Ring, donut, bars and columns |
| `src/interest` | The interest form and its words |
| `src/copy/app.js` | Every word inside the app, Arabic and English |
| `src/styles` | Colours and sizes. `lively.css` holds the glow, wings and movement |
| `src/feathers` | The feather animations. `Feathers.jsx` has the parts to reuse in a page |
| `design/MOVEMENT.md` | What moves, where, and how to change it |
| `design` | The drawn screens and the design rules |

## 5. Prompts for Claude Code

Paste them one at a time. Check the result and commit after each one. What changed since the first zip is in `CHANGES.md`.

### Prompt 1: add it beside the old frontend

```text
Read START-HERE.md, CHANGES.md and ENDPOINTS.md in the new dawwin-frontend-app zip.
Work on the new-ui branch. Add the app in its own folder beside the old frontend. Do not delete or change the old one, and do not upgrade any package in the repo.
It already uses Vite 6 and react-router-dom 7. If the repo has a different version of React, Vitest or Tailwind, use the repo's version, or tell me what breaks.
Keep the new app in JavaScript for now. Point tests/endpoints.test.js at docs/api/openapi.json and run its tests together with the existing 32.
Tell me what you added and how to start both apps. Then stop.
```

### Prompt 2: replace the guesses with the real names

```text
In the new app:
1. src/app/can.js: put the real permission names from our backend in NEEDS. Test with an admin, a department manager and a normal member.
2. src/api/shapes.js: for each endpoint under "Answers the app reads" in ENDPOINTS.md, open its FastAPI code and make the function read the real field names. Document the missing response models in FastAPI without changing what they return.
3. src/pages/team/Person.jsx: use the real values of action in POST /auth/users/{user_id}/status, and add "block" the way the old app does it.
4. src/app/saved.js: write the old app's names in OLD, only if the values mean the same thing. Check that a signed in user stays signed in and keeps the language.
5. public/platform-callback.html: check it receives what our backend sends back, and that the provider is known.
Show me a table: what was guessed, what is real, what you changed.
```

### Prompt 3: test with the real backend

```text
Start the backend with a test database and run the new frontend with npm run dev.
Go through every page in the table in START-HERE.md, in Arabic and English, on 390 and 1440 wide.
Test one real recording from upload to Odoo, using a test Odoo database only.
Also sign in as a normal member and check that they cannot see or do what only an admin can.
Fix what is broken and give me a list of what you tested and what you found.
```

### Prompt 4: public sign up in the backend

```text
Our landing page lets a visitor create an account and a workspace, but the API has no public sign up.
First read the current auth and workspace code and show me a short plan. Wait for my OK before writing code.
We need:
- A public register endpoint: name, email, password. Hash the password the same way the app does now.
- A confirmation email, and a limit on repeated attempts.
- The same answer whether or not the email already exists, so nobody can find out who has an account.
- A new user can create one first workspace and becomes its admin. The existing with_departments option still works.
- Sign in and password reset by email. Existing usernames keep working.
- Tests for each case, and documented responses in OpenAPI.
Then connect it in src/pages/Welcome.jsx. If a request fails, throw an Error with a short clear message; the form shows it.
```

### Prompt 5: receive the interest form

```text
The landing page and /contact have a form for people who want a demo or a plan. It sends JSON to POST /public/interest, which does not exist yet.
First read how the backend saves data, sends email and limits requests, and show me a short plan. Wait for my OK before writing code.
We need:
- POST /public/interest without sign in. Fields: kind (demo, plan, question), plan (start, team, company or empty), name, email, company, phone, size, message, consent, lang, source, website.
- Check every field and its length. Refuse when consent is not true. When "website" is not empty it is a robot: answer 201 and save nothing.
- Limit requests from one address, and answer 429 when it is too many.
- Save each request with its date and a status (new, contacted, closed). Never write personal data in the logs.
- Tell me by email about each new one. If I say yes, also create a lead in our own Odoo CRM, not in a customer's Odoo.
- GET and PATCH for these requests, only for the owner of the product, not for workspace admins.
- A way to delete a request when the person asks.
- Tests for each case, and documented responses in OpenAPI.
```

Without the backend, `VITE_INTEREST_URL` can point to another address that accepts JSON, for example an n8n webhook. That address must allow requests from your site (CORS).

## 6. Before you put it online

- If your site blocks inline scripts, nothing changes: `platform-callback.html` loads its script from a file.
- Sign up shows "Sign up is not open yet" until prompt 4 is done.
- The sign in token is kept in the browser's local storage. A cookie that scripts cannot read (httpOnly) is safer; it needs a change in the backend.
- Recordings are downloaded with the token in the request header, not in the link. A long video is downloaded in full before it plays. A short-lived link from the backend would fix this safely.
- Your web server must send `index.html` for every page address, and pass `/api` to the backend.
- Change words and prices of the landing page in `src/landing/copy.js`. Plans and payments do not exist in the backend yet.
- Commit without `.env`, keys or real meeting recordings.
- Add your privacy policy and terms, and link them from sign up and from the interest form, which collects names, emails and phone numbers.
