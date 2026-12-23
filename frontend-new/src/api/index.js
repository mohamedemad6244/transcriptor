// Every endpoint in openapi.json, once, with the name the pages use.
import { call, upload } from './client.js';
import * as shape from './shapes.js';

const get = (path, query) => call('GET', path, { query });
const post = (path, body, query) => call('POST', path, { body, query });
const put = (path, body) => call('PUT', path, { body });
const patch = (path, body) => call('PATCH', path, { body });
const del = (path, query) => call('DELETE', path, { query });
const id = encodeURIComponent;
const list =
  (read, ...names) =>
  (r) =>
    shape.listOf(r, ...names).map(read);

export const api = {
  // ---- Signing in and my account
  signIn: (body) => post('/auth/login', body),
  askForReset: (body) => post('/auth/password-reset-requests', body),
  me: () => get('/auth/me'),
  changePassword: (old_password, new_password) => put('/auth/me/password', { old_password, new_password }),
  saveOdooKey: (login, api_key) => put('/auth/me/odoo-key', { login, api_key }),
  removeOdooKey: () => del('/auth/me/odoo-key'),

  // ---- Accounts
  users: () => get('/auth/users').then((r) => r.data),
  addUser: (body) => post('/auth/users', body),
  updateUser: (user, body) => put(`/auth/users/${user}`, body),
  deleteUser: (user) => del(`/auth/users/${user}`),
  resetPassword: (user) => post(`/auth/users/${user}/reset-password`),
  setUserStatus: (user, body) => post(`/auth/users/${user}/status`, body),
  userHistory: (user) => get(`/auth/users/${user}/history`).then(list(shape.userEvent, 'history', 'events')),

  // ---- Meetings
  meetings: (query) => get('/meetings', query),
  uploadMeeting: (fields, onProgress) => upload('/meetings', fields, onProgress),
  meeting: (m) => get(`/meetings/${id(m)}`),
  updateMeeting: (m, body) => patch(`/meetings/${id(m)}`, body),
  deleteMeeting: (m) => del(`/meetings/${id(m)}`),
  // The API also accepts the sign in token in the link. We send it in the header, so it never lands in history or logs.
  media: (m) => call('GET', `/meetings/${id(m)}/media`, { as: 'blob' }),
  renameSpeakers: (m, renames) => put(`/meetings/${id(m)}/speakers`, { renames }),
  updateLine: (m, index, text) => patch(`/meetings/${id(m)}/segments/${index}`, { text }),
  saveNotes: (m, notes) => put(`/meetings/${id(m)}/notes`, { notes }),
  addTask: (m, body) => post(`/meetings/${id(m)}/action-items`, body),
  updateTask: (m, ref, body) => patch(`/meetings/${id(m)}/action-items/${id(ref)}`, body),
  deleteTask: (m, ref) => del(`/meetings/${id(m)}/action-items/${id(ref)}`),
  makeSummary: (m) => post(`/meetings/${id(m)}/summary`),
  makeAnalysis: (m) => post(`/meetings/${id(m)}/analysis`),
  askMeeting: (m, question) => post(`/meetings/${id(m)}/ask`, { question }),
  clearChat: (m) => del(`/meetings/${id(m)}/chat`),
  retryMeeting: (m) => post(`/meetings/${id(m)}/retry`),
  translate: (m) => post(`/meetings/${id(m)}/translate`),
  exportMeeting: (m, format) => call('GET', `/meetings/${id(m)}/export`, { query: { format }, as: 'blob' }),

  // ---- Odoo
  odooSettings: () => get('/odoo/settings'),
  saveOdooSettings: (body) => put('/odoo/settings', body),
  testOdoo: () => post('/odoo/test'),
  odooProjects: () => get('/odoo/projects').then((r) => r.data),
  odooUsers: () => get('/odoo/users').then((r) => r.data),
  sendTasks: (m, project_id, items) => post(`/odoo/assign/${id(m)}`, { project_id, items }),
  forgetSent: (m, task_id) => del(`/odoo/assign/${id(m)}`, { task_id }),
  taskDrafts: (meeting_id, task_ids) =>
    post('/odoo/task-drafts', { meeting_id, task_ids, app_url: location.origin, use_ai: true }).then((r) => r.drafts),
  syncTasks: () => post('/odoo/tasks/sync'),
  projectProgress: () => get('/odoo/project-progress').then(list(shape.projectProgress, 'projects')),
  odooSender: () => get('/odoo/sender').then(shape.address),
  odooUserEmail: (user) => get(`/odoo/users/${user}/email`).then(shape.address),
  sendEmail: (body) => post('/odoo/send-email', body),
  sendChat: (odoo_user_id, message) => post('/odoo/send-chat', { odoo_user_id, message }),

  // ---- Today, tasks and the week
  tasks: () => get('/dashboard/tasks').then((r) => r.data),
  overview: () => get('/dashboard/overview'),
  digest: () => get('/dashboard/digest').then(shape.digest),

  // ---- Settings
  glossary: () => get('/settings/glossary').then(shape.terms),
  saveGlossary: (terms) => put('/settings/glossary', { terms }),
  addTerm: (term) => post('/settings/glossary/terms', { term }),
  costs: () => get('/settings/costs').then(shape.costRows),
  appSettings: () => get('/settings/app').then(shape.appFields),
  saveAppSettings: (body) => put('/settings/app', body),

  // ---- Projects, search and sharing
  projects: () => get('/projects').then(list(shape.project, 'projects')),
  addProject: (body) => post('/projects', body),
  updateProject: (p, body) => put(`/projects/${p}`, body),
  deleteProject: (p) => del(`/projects/${p}`),
  setProjectDepartments: (p, departments) => put(`/projects/${p}/departments`, { departments }),
  search: (q, project_id) => get('/search', { q, project_id }).then(shape.searchHits),
  askAll: (question, project_id) => post('/ask', { question, project_id: project_id || null }),
  addShare: (m, body) => post(`/meetings/${id(m)}/shares`, body).then((r) => shape.share(r?.share ?? r)),
  shares: (m) => get(`/meetings/${id(m)}/shares`).then(list(shape.share, 'shares')),
  removeShare: (token) => del(`/shares/${id(token)}`),
  publicShare: (token) => get(`/public/shares/${id(token)}`).then(shape.publicMeeting),

  // ---- Workspaces and people
  access: () => get('/access/me').then(shape.access),
  permissions: () => get('/permissions').then(shape.permissionGroups),
  addWorkspace: (body) => post('/workspaces', body),
  switchWorkspace: (w) => post(`/workspaces/${w}/switch`),
  updateWorkspace: (body) => put('/workspaces/current', body),
  moveOwnership: (user_id) => put('/workspaces/current/owner', { user_id }),
  roles: () => get('/roles').then(list(shape.role, 'roles')),
  addRole: (body) => post('/roles', body),
  updateRole: (r, body) => put(`/roles/${r}`, body),
  deleteRole: (r, move_to) => del(`/roles/${r}`, { move_to }),
  departments: () => get('/departments').then(list(shape.department, 'departments')),
  addDepartment: (body) => post('/departments', body),
  updateDepartment: (d, body) => put(`/departments/${d}`, body),
  deleteDepartment: (d) => del(`/departments/${d}`),
  members: () => get('/members').then(list(shape.member, 'members')),
  addMember: (body) => post('/members', body),
  updateMember: (user, body) => put(`/members/${user}`, body),
  removeMember: (user) => del(`/members/${user}`),

  // ---- Connected apps
  platforms: () => get('/platforms').then(shape.platforms),
  connect: (p) => post(`/platforms/${id(p)}/connect`).then(shape.connectUrl),
  confirmConnect: (p, code, state) => post(`/platforms/${id(p)}/confirm`, { code, state }),
  disconnect: (p) => del(`/platforms/${id(p)}`),
  agenda: (p, start, end, refresh) =>
    get(`/platforms/${id(p)}/agenda`, { start, end, refresh }).then(list(shape.agendaItem, 'events', 'agenda')),
  platformFiles: (p) => get(`/platforms/${id(p)}/items`).then(list(shape.platformFile, 'items', 'files')),
  importFile: (p, body) => post(`/platforms/${id(p)}/import`, body),
  queueImport: (p, body) => post(`/platforms/${id(p)}/queue`, body),
  setAutomatic: (p, destination) => put(`/platforms/${id(p)}/automatic`, destination),
  importHistory: () => get('/platforms/imports/history').then(list(shape.importJob, 'imports', 'jobs', 'history')),
  retryImport: (job) => post(`/platforms/imports/${id(job)}/retry`),
};
