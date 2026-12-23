# Endpoints to check

All 95 endpoints are used (the health check needs no screen). Every request the app sends was checked against your `openapi.json`, and all of them fit.

**The part to check is the answers.** 55 endpoints do not say in `openapi.json` what they return. The app reads these answers in one file, `src/api/shapes.js`. It accepts the usual field names, but the names there are a careful guess until someone compares them with your FastAPI code.

## Answers the app reads (26)

| Endpoint | Read by, in `src/api/shapes.js` |
|---|---|
| `GET /auth/users/{user_id}/history` | `userEvent` |
| `GET /odoo/sender` | `address` |
| `GET /odoo/users/{user_id}/email` | `address` |
| `GET /odoo/project-progress` | `projectProgress` |
| `GET /dashboard/digest` | `digest` |
| `GET /dashboard/overview` | `monthCost` |
| `GET /settings/glossary` | `terms` |
| `GET /settings/costs` | `costRows` |
| `GET /settings/app` | `appFields` |
| `GET /projects` | `project` |
| `GET /search` | `searchHits` |
| `POST /meetings/{meeting_id}/shares` | `share` |
| `GET /meetings/{meeting_id}/shares` | `share` |
| `GET /public/shares/{share_token}` | `publicMeeting` |
| `GET /access/me` | `access` |
| `GET /permissions` | `permissionGroups` |
| `POST /workspaces/{workspace_id}/switch` | token, only if there is one |
| `GET /roles` | `role` |
| `GET /departments` | `department` |
| `GET /members` | `member` |
| `GET /platforms` | `platforms` |
| `POST /platforms/{provider}/connect` | `connectUrl` |
| `GET /platforms/{provider}/agenda` | `agendaItem` |
| `GET /platforms/{provider}/items` | `platformFile` |
| `POST /platforms/{provider}/import` | the id of the new meeting |
| `GET /platforms/imports/history` | `importJob` |

## Answers the app does not read (29)

It only needs to know that the request worked.

- `POST /auth/password-reset-requests`
- `POST /odoo/send-email`
- `POST /odoo/send-chat`
- `POST /odoo/tasks/sync`
- `PUT /settings/glossary`
- `POST /settings/glossary/terms`
- `PUT /settings/app`
- `POST /projects`
- `PUT /projects/{project_id}`
- `DELETE /projects/{project_id}`
- `PUT /projects/{project_id}/departments`
- `DELETE /shares/{share_token}`
- `POST /workspaces`
- `PUT /workspaces/current`
- `PUT /workspaces/current/owner`
- `POST /roles`
- `PUT /roles/{role_id}`
- `DELETE /roles/{role_id}`
- `POST /departments`
- `PUT /departments/{department_id}`
- `DELETE /departments/{department_id}`
- `POST /members`
- `PUT /members/{user_id}`
- `DELETE /members/{user_id}`
- `POST /platforms/{provider}/confirm`
- `DELETE /platforms/{provider}`
- `PUT /platforms/{provider}/automatic`
- `POST /platforms/{provider}/queue`
- `POST /platforms/imports/{job_id}/retry`

## Other things to check

| What | Where | Why |
|---|---|---|
| Values of `action` in `POST /auth/users/{user_id}/status` | `src/pages/team/Person.jsx`, top of the file | The app sends `hold` and `activate`. The allowed values are not in `openapi.json`. |
| Turning off automatic import | `src/pages/settings/Apps.jsx` | The app sends `null`, which `openapi.json` allows. Check that it means "off". |
| `clear_NAME` in `PUT /settings/app` | `src/pages/settings/System.jsx` | Written in your endpoint description. |
| Permission names | `src/app/can.js` | They decide which menus and buttons a person sees. The names there are guesses; an admin always sees everything. |
| Return address of connected apps | `public/platform-callback.html` | It opens `/connect` with the same `code` and `state`. The app remembers which provider was chosen. |
| Shortest password | `src/pages/PasswordForm.jsx` | The app asks for 6 characters or more. Use the same number as the backend. |
