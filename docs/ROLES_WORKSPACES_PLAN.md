# Workspaces, departments, roles and the Odoo switch: plan (Dec 10, 2026)

## Where we are today

- One shared database: users, meetings, projects, share links, settings, jobs and usage have no workspace.
- Three fixed roles (`admin`, `manager`, `member`) checked by name in about 40 places (`require_roles(...)`)
  and in the frontend (`user.role === 'admin'`).
- Meeting visibility is one global setting, `MEETING_VISIBILITY` = `all` | `own`.
- Odoo is one shared connection (Settings or `.env`), always on.
- Gap: `DELETE /meetings/{id}` only checks that someone is signed in.

## Concepts

| Concept | What it is |
|---|---|
| Workspace | One company or team. Its own people, roles, departments, meetings, projects, settings and Odoo. Nothing crosses workspaces. |
| Membership | A person in a workspace, with one role there. One account can belong to several workspaces with different roles. |
| Department | A group inside a workspace: HR, Operations, Marketing, Sales, AI team (editable). People, meetings and projects belong to one. A department has heads. |
| Role | A named set of actions, each with a reach. Defined per workspace. Admin is a protected system role. |
| Reach | How far an action goes: Own, My department, Departments I head, All. |

## Decisions taken (defaults; change them here if needed)

1. Any Admin of a workspace can create a new workspace and becomes its Admin.
2. A workspace holds many projects; a workspace is not a project.
3. One Odoo connection per workspace, off by default for new workspaces.
4. A person has one main department (more may be added later; v1 stores one).
5. Members can read all meetings (as asked: "member can read all meetings"); any role can be
   narrowed to "My department" or Own in the role editor.
6. Member delete is limited to Own.
7. Managers see only the departments they head, unless the workspace setting "Managers see all" is on,
   or the person has the "Sees all departments" exception.
8. Admins always see everything in their workspace. The last Admin cannot be removed or demoted.

## Actions

Actions marked ◐ take a reach.

| Group | Actions |
|---|---|
| Meetings | `meetings.view` ◐ · `meetings.create` · `meetings.edit` ◐ (rename, tag, move project) · `meetings.delete` ◐ · `meetings.export` ◐ |
| Transcript | `transcript.edit` ◐ (edit lines, speakers, translate, re-run) |
| Summary | `summary.generate` ◐ (summary, gaps, decisions) · `notes.use` |
| Tasks | `tasks.edit` ◐ (owner, due date, add, delete, done) |
| Odoo (only when Odoo is on) | `odoo.send` · `odoo.sync` · `odoo.message` |
| Sharing | `share.manage` ◐ |
| Projects | `projects.view` ◐ · `projects.manage` (create, edit, delete) |
| Insights | `insights.ask` · `insights.search` · `insights.digest` · `insights.usage` |
| Team | `team.view` · `team.manage` (invite, edit, hold, reset passwords, assign roles and departments) |
| Roles | `roles.manage` |
| Workspace | `workspace.settings` (appearance, glossary, prices, access) · `workspace.ai` (models, keys, Langfuse) · `workspace.odoo` (switch and connection) |

### Default roles

| Role | Manager role | Grants |
|---|---|---|
| Admin (system) | yes | every action, reach All |
| Manager | yes | meetings, transcript, summary, tasks, sharing at reach "Departments I head"; projects; Odoo send and sync; insights; team view |
| Member | no | view meetings (All), create, edit/delete/export Own, transcript and summary Own, tasks Own, notes, Ask, Search |

Migration: today's `admin` → Admin, `manager` → Manager, `member` → Member. Everyone and
everything goes into department "General"; every migrated manager is made a head of General, so
"Departments I head" keeps today's access. If `MEETING_VISIBILITY=own`, Member view reach starts at
Own so nobody gains access they did not have. Departments replace the "Oversees" idea from the first
draft: a manager manages what people in the departments they head made.

## Manager visibility switch

Settings → Access: "What managers can see": only their own departments (default) or all meetings and
projects. A manager role with reach "Departments I head" is lifted to "All" when the switch is on.
Per-person exception in Team → People: "Sees all departments".

## Odoo switch

Settings → Odoo connection: "Use Odoo in this workspace". Off: every Odoo control is hidden, the backend
refuses Odoo calls with "Odoo is turned off for this workspace.", saved connection and sent-task records
are kept. Odoo actions in the role editor are shown greyed while off.

## Backend

- Tables: `workspaces`, `memberships` (user, workspace, role, department, is_head, sees_all, status),
  `roles` (workspace, name, description, color, is_system, is_manager), `role_permissions`
  (role, action, reach), `departments` (workspace, name, color).
- `workspace_id` on meetings, projects, share links, settings, jobs, usage; `department_id` on
  meetings and projects.
- The sign-in token carries the current workspace. `get_current_member` returns user + membership +
  permissions. `require_perm("meetings.delete")` replaces `require_roles`; `can(member, action, obj)`
  applies the reach. Every list query filters by workspace.
- Endpoints: `/workspaces` (list, create, switch, update), `/roles` (CRUD), `/permissions`,
  `/departments` (CRUD), `/members` (role, department, exception). `/auth/me` returns workspaces,
  current workspace, permissions and `odoo_enabled`.
- First run: everything existing goes into a workspace "MeetScribe", department "General".

## Frontend

- Sidebar workspace card becomes a switcher with "Create workspace".
- Team page tabs: People · Roles · Departments, under the animated Team banner.
- Roles: role list, permission editor grouped as above with reach dropdowns, Manager role checkbox,
  plain-words preview, one Save button.
- Departments: list with heads, people, meetings; one New department button.
- Settings → Access (manager switch) and Settings → Odoo (on/off switch).
- A `can('…')` hook replaces role-name checks; Odoo controls hidden when Odoo is off.

## Order of work

1. Mockups: switcher, Team (People, Roles, Departments), Settings → Access and Odoo switch.
2. Backend: workspaces + migration; departments; roles/permissions with reach; Odoo switch; tests.
3. Frontend: new pages and permission-based showing and hiding.
4. Check every role × department × setting combination; no data crosses workspaces.
