import { expect, test } from 'vitest';
import { access, permissionGroups, projectProgress, searchHits } from '../src/api/shapes.js';
import { canDo, mayOnMeeting, NEEDS } from '../src/app/can.js';

// The answers below have the same fields as the backend gives (see backend/app/schemas/response_docs.py).
const me = (permissions, extra = {}) =>
  access({ workspace: { id: 1, name: 'W', owner: { id: 7, name: 'Owner' } }, workspaces: [], role: { name: 'R' }, permissions, ...extra });
// The three roles a new workspace starts with (member_permissions, manager_permissions and admin_permissions in access_service.py).
const MEMBER = {
  'meetings.view': 'all',
  'projects.view': 'all',
  'meetings.create': true,
  'meetings.edit': 'own',
  'notes.use': true,
  'insights.ask': true,
  'insights.search': true,
};
const MANAGER = {
  ...MEMBER,
  'meetings.view': 'heads',
  'meetings.edit': 'heads',
  'projects.manage': true,
  'team.view': true,
  'insights.digest': true,
};
const ODOO = { 'odoo.send': true, 'odoo.sync': true }; // only in the answer while Odoo is on in the workspace
const ADMIN = Object.fromEntries(
  [
    'team.view',
    'team.manage',
    'roles.manage',
    'workspace.settings',
    'workspace.odoo',
    'projects.manage',
    'odoo.send',
    'odoo.sync',
    'odoo.message',
  ].map((k) => [k, true]),
);

test('a normal member sees no admin parts, also when the answer is empty or late', () => {
  for (const a of [null, {}, access({}), me(MEMBER)]) for (const what of Object.keys(NEEDS)) expect(canDo({}, a, what), what).toBe(false);
});
test('a department manager sees the people and may add projects, and nothing else', () => {
  const a = me(MANAGER);
  expect(Object.keys(NEEDS).filter((what) => canDo({}, a, what))).toEqual(['people', 'projects']);
  const withOdoo = me({ ...MANAGER, ...ODOO });
  expect(Object.keys(NEEDS).filter((what) => canDo({}, withOdoo, what))).toEqual(['people', 'projects', 'sendToOdoo', 'syncOdoo']);
});
test('an admin of a second workspace sees everything except what belongs to the server', () => {
  const a = me(ADMIN, { role: { name: 'Admin', is_admin: true } });
  expect(Object.keys(NEEDS).filter((what) => !canDo({}, a, what))).toEqual(['odoo', 'system', 'glossary']);
});
test('an admin of the main workspace sees everything', () => {
  const a = me(ADMIN, { server_admin: true });
  for (const what of Object.keys(NEEDS)) expect(canDo({}, a, what), what).toBe(true);
});
test('the owner of the workspace is read from /access/me', () => {
  expect(me({}).workspace.owner_id).toBe(7);
});
test('permissions are grouped, and an action with a reach offers the reaches', () => {
  const groups = permissionGroups({
    reaches: ['own', 'all'],
    actions: [
      { key: 'meetings.view', group: 'Meetings', label: 'View', reach: true, odoo: false },
      { key: 'meetings.create', group: 'Meetings', label: 'Upload', reach: false, odoo: false },
      { key: 'team.view', group: 'Team', label: 'View team', reach: false, odoo: false },
    ],
  });
  expect(groups.map((g) => [g.title, g.items.map((x) => x.key)])).toEqual([
    ['Meetings', ['meetings.view', 'meetings.create']],
    ['Team', ['team.view']],
  ]);
  expect(groups[0].items[0].choices).toEqual(['own', 'all']);
  expect(groups[0].items[1].choices).toBe(null);
});
test('search and Odoo progress are read the way the API gives them', () => {
  expect(searchHits({ query: 'x', results: [{ meeting_id: 'm', meeting_title: 'T', start: 4, text: 'x' }] })).toMatchObject([
    { meeting_id: 'm', title: 'T', start: 4, text: 'x' },
  ]);
  expect(projectProgress({ 3: { total: 5, done: 2, meeting_tasks: 1, meeting_tasks_done: 0 } })).toEqual([
    { project_id: 3, total: 5, done: 2, sent: 1, sent_done: 0 },
  ]);
  expect(projectProgress({})).toEqual([]);
});

test('controls on a meeting follow the reach of the action', () => {
  const sara = { id: 5 };
  const a = me({ 'meetings.edit': 'own', 'meetings.export': 'all', 'tasks.edit': 'heads', 'notes.use': true });
  expect(mayOnMeeting(sara, a, 'meetings.edit', { owner_id: 5 })).toBe(true);
  expect(mayOnMeeting(sara, a, 'meetings.edit', { owner_id: 9 })).toBe(false);
  expect(mayOnMeeting(sara, a, 'meetings.export', { owner_id: 9 })).toBe(true);
  expect(mayOnMeeting(sara, a, 'notes.use', { owner_id: 9 })).toBe(true);
  expect(mayOnMeeting(sara, a, 'share.manage', { owner_id: 5 })).toBe(false); // the role does not have it at all
  expect(mayOnMeeting(sara, a, 'tasks.edit', { owner_id: 9 })).toBe(true); // the server decides by department
  expect(mayOnMeeting(sara, null, 'meetings.edit', { owner_id: 5 })).toBe(false);
});
