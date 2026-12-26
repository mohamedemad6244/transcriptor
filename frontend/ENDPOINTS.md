# Endpoints to check

All 95 endpoints are used (the health check needs no screen). Every request the app sends was checked against your `openapi.json`, and all of them fit.

**The answers were checked on 23 December 2026.** 55 endpoints did not say in `openapi.json` what they return. Each one was read in the FastAPI code, `src/api/shapes.js` now reads the real field names only, and the backend documents every answer in `backend/app/schemas/response_docs.py`. The backend test `backend/app/test/test_response_docs.py` calls the API and fails when an answer gains, loses or renames a field. The two lists below are kept as the list of what was checked.

## Answers the app reads (26)

| Endpoint | Read by, in `src/api/shapes.js` |
|---|---|
| `GET /auth/users/{user_id}/history` | `userHistory` |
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
| `GET /platforms/{provider}/agenda` | `agenda` |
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
| Values of `action` in `POST /auth/users/{user_id}/status` | `src/pages/team/Person.jsx`, top of the file | Checked: `hold` (with `until`), `block` and `activate`. The app sends all three. |
| Turning off automatic import | `src/pages/settings/Apps.jsx` | Checked: `null` means off. Calendar apps have no automatic import. |
| `clear_NAME` in `PUT /settings/app` | `src/pages/settings/System.jsx` | Written in your endpoint description. |
| Permission names | `src/app/can.js` | Checked: the real names from `GET /permissions`. `server_admin` from `GET /access/me` decides the Odoo connection, the system settings and removing glossary terms. |
| Return address of connected apps | `public/platform-callback.html` | Checked: the backend sends `code` and `state` only, to `/platform-callback.html`. The app remembers which provider was chosen. Not tried with a real Google, Microsoft or Zoom account. |
| Shortest password | `src/pages/PasswordForm.jsx` | Checked: 6 in both. |
