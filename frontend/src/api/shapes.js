// How the app reads the answers of the API. Every function here was written from the FastAPI code,
// and backend/app/test/test_response_docs.py checks that the real answers still have these fields.
// The route that gives each answer is named above its function.

export const listOf = (r) => (Array.isArray(r) ? r : []);

// GET /projects, and the answer of POST and PUT /projects
export const project = (p) => ({
  id: p.id,
  name: p.name ?? '',
  client: p.client ?? '',
  color: p.color ?? '',
  odoo_project_id: p.odoo_project_id ?? null,
  odoo_project_name: p.odoo_project_name ?? '',
  departments: (p.departments ?? []).map((d) => d.id),
  meetings: p.meetings ?? 0,
  minutes: p.minutes ?? 0,
  open_tasks: p.open_action_items ?? 0,
});
// GET /odoo/project-progress: { "<project id>": { total, done, meeting_tasks, meeting_tasks_done } }, or {} when no project is linked
export const projectProgress = (r) =>
  Object.entries(r ?? {}).map(([id, x]) => ({
    project_id: Number(id),
    done: x.done ?? 0,
    total: x.total ?? 0,
    sent: x.meeting_tasks ?? 0,
    sent_done: x.meeting_tasks_done ?? 0,
  }));

// GET /departments
export const department = (d) => ({
  id: d.id,
  name: d.name ?? '',
  color: d.color ?? '',
  members: d.people ?? 0,
  heads: d.heads ?? [],
  meetings: d.meetings ?? 0,
  projects: d.projects ?? [],
});
// GET /roles. `permissions` is { "meetings.view": "own" | "department" | "heads" | "all", "team.view": true }.
export const role = (r) => ({
  id: r.id,
  name: r.name ?? '',
  description: r.description ?? '',
  color: r.color ?? '',
  is_manager: !!r.is_manager,
  permissions: r.permissions ?? {},
  members: r.people ?? 0,
  locked: !!r.is_system, // the Admin role: it always has everything and cannot be deleted
});
// GET /members. The owner of the workspace is not marked here; it is in GET /access/me (workspace.owner).
export const member = (m) => ({
  id: m.user_id,
  username: m.username ?? '',
  name: m.display_name || m.username || '',
  is_active: !!m.is_active,
  role_id: m.role?.id ?? null,
  role_name: m.role?.name ?? '',
  departments: (m.departments ?? []).map((d) => ({ id: d.id, name: d.name ?? '', is_head: !!d.is_head })),
  sees_all: !!m.sees_all,
});
// GET /permissions: { reaches: ["own", ...], actions: [{ key, group, label, reach, odoo }] }.
// An action with reach: true takes one of the reaches as its value. The others are on or off.
export const permissionGroups = (r) => {
  const groups = [];
  for (const a of r?.actions ?? []) {
    let g = groups.find((x) => x.title === a.group);
    if (!g) groups.push((g = { title: a.group, items: [] }));
    g.items.push({ key: a.key, label: a.label, help: '', choices: a.reach ? (r.reaches ?? []) : null, odoo: !!a.odoo });
  }
  return groups;
};

// GET /access/me. `permissions` holds only what this person may do here: { "team.view": "all", ... }.
const space = (w) => ({
  id: w.id,
  code: w.code ?? '',
  name: w.name ?? '',
  color: w.color ?? '',
  odoo_enabled: !!w.odoo_enabled,
  managers_see_all: !!w.managers_see_all,
  owner_id: w.owner?.id ?? null,
  owner_name: w.owner?.name ?? '',
});
export const access = (r) => ({
  workspaces: (r?.workspaces ?? []).map(space),
  workspace: r?.workspace ? space(r.workspace) : space({}),
  role: r?.role?.name ?? '',
  is_admin: !!r?.role?.is_admin,
  is_manager: !!r?.role?.is_manager,
  // Admin of the main workspace: the only one who may change the Odoo connection, the glossary and system settings.
  server_admin: !!r?.server_admin,
  departments: r?.departments ?? [],
  permissions: r?.permissions ?? {},
});

// GET /auth/users/{user_id}/history: the person's meetings and tasks, not a log of events.
export const userHistory = (r) => ({
  meetings: r?.stats?.meetings ?? 0,
  minutes: r?.stats?.minutes ?? 0,
  tasks: r?.stats?.action_items ?? 0,
  sent: r?.stats?.sent_to_odoo ?? 0,
  given: r?.stats?.assigned_to_them ?? 0,
  recent: (r?.meetings ?? []).map((m) => ({ id: m.id, title: m.title ?? '', at: m.created_at ?? null })),
  open: (r?.tasks ?? []).map((x) => ({
    task: x.task ?? '',
    meeting_id: x.meeting_id,
    meeting_title: x.meeting_title ?? '',
    due: x.deadline ?? x.due ?? '',
    sent: !!x.assigned,
  })),
});

// GET /platforms: { storage, providers: { google: { configured, connected, automatic, error, last_check }, ... } }
const NAMES = {
  google: 'Google Meet',
  microsoft: 'Microsoft Teams',
  zoom: 'Zoom',
  'google-calendar': 'Google Calendar',
  'microsoft-calendar': 'Outlook Calendar',
};
export const platforms = (r) =>
  Object.entries(r?.providers ?? {}).map(([provider, p]) => ({
    provider,
    name: NAMES[provider] ?? provider,
    calendar: provider.endsWith('-calendar'),
    connected: !!p.connected,
    available: !!p.configured,
    automatic: !!p.automatic,
    error: p.error ?? '',
  }));
// GET /platforms/{provider}/items, for recordings: [{ id, name, date, imported }]
export const platformFile = (x) => ({ id: String(x.id), name: x.name ?? '', at: x.date ?? null, imported: !!x.imported });
// GET /platforms/imports/history. `state` is queued, downloading, transcribing, analyzing, retrying, failed or imported.
export const importJob = (j) => ({
  id: j.id,
  name: j.title ?? '',
  provider: j.provider ?? '',
  status: j.state ?? '',
  error: j.error ?? '',
  at: j.created ? new Date(j.created * 1000).toISOString() : null, // the API gives seconds
  meeting_id: j.meeting_id ?? null,
});
// GET /platforms/{provider}/agenda: { items: [{ id, name, date, end, links }], synced_at, stale }
export const agenda = (r) =>
  (r?.items ?? []).map((e) => ({
    id: e.id,
    title: e.name ?? '',
    start: e.date,
    end: e.end ?? null,
    place: '',
    people: undefined,
    link: e.links?.[0] ?? '',
  }));

// POST and GET /meetings/{meeting_id}/shares
export const share = (s) => ({
  token: s.token,
  expires_at: s.expires_at ?? null,
  include_transcript: !!s.include_transcript,
  created_at: s.created_at ?? null,
  created_by: s.created_by ?? '',
});
// GET /public/shares/{share_token}. `summary` is null before a summary is made; `transcript` is null unless it was shared.
export const publicMeeting = (r) => ({
  title: r?.title ?? '',
  created_at: r?.date ?? null,
  duration: r?.duration ?? null,
  expires_at: r?.expires_at ?? null,
  summary: r?.summary?.summary ?? '',
  decisions: r?.summary?.decisions ?? [],
  open_questions: r?.summary?.open_questions ?? [],
  tasks: r?.summary?.action_items ?? [],
  segments: r?.transcript ?? [],
});

// GET /search: { query, results: [{ meeting_id, meeting_title, meeting_date, project_id, index, start, text }] }
export const searchHits = (r) =>
  (r?.results ?? []).map((x) => ({
    kind: 'transcript',
    meeting_id: x.meeting_id,
    title: x.meeting_title ?? '',
    text: x.text ?? '',
    speaker: '',
    time: '',
    start: x.start,
    at: x.meeting_date ?? null,
  }));

// GET /dashboard/digest: { start, end, outcomes: [{ kind: decision | task | question, text, meeting_id, meeting_title, ... }] }
export const digest = (r) => ({
  from: r?.start,
  to: r?.end,
  summary: '', // the API writes no text for the week
  decisions: (r?.outcomes ?? [])
    .filter((x) => x.kind === 'decision')
    .map((x) => ({ text: x.text ?? '', meeting_id: x.meeting_id ?? null, meeting_title: x.meeting_title ?? '' })),
});
// GET /dashboard/overview: cost_this_month.total_cost is null when no price is set
export const monthCost = (r) => (typeof r?.cost_this_month?.total_cost === 'number' ? r.cost_this_month.total_cost : undefined);

// GET /settings/app: { NAME: { value, is_set, source, kind } }. For a secret, value is null and is_set says if one is saved.
export const appFields = (r) =>
  Object.entries(r ?? {}).map(([name, f]) => {
    const secret = f.is_set !== null && f.is_set !== undefined;
    return {
      name,
      label: name,
      help: '',
      secret,
      isSet: !!f.is_set,
      value: secret ? '' : String(f.value ?? ''),
      choices: null,
      fromFile: f.source === '.env',
    };
  });
// GET /settings/costs: five values, by name
export const costRows = (r) => Object.entries(r ?? {}).map(([k, v]) => ({ name: k.replaceAll('_', ' '), value: v }));
// GET /settings/glossary: { terms, env_terms }
export const terms = (r) => r?.terms ?? [];
// GET /odoo/sender and GET /odoo/users/{user_id}/email
export const address = (r) => r?.email ?? '';
// POST /platforms/{provider}/connect: { url, state }
export const connectUrl = (r) => r?.url ?? '';
