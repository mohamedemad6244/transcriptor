// 56 of the 96 endpoints do not say in openapi.json what they return.
// These functions read them carefully: they accept the usual names and give the pages one steady shape.
// When you know the real shape, make the matching function exact. The list is in ENDPOINTS.md.

const first = (obj, ...names) => {
  for (const n of names) if (obj?.[n] !== undefined && obj[n] !== null) return obj[n];
  return undefined;
};
export const listOf = (r, ...names) => {
  if (Array.isArray(r)) return r;
  if (!r || typeof r !== 'object') return [];
  const named = first(r, ...names, 'data', 'items', 'results');
  if (Array.isArray(named)) return named;
  return Object.values(r).find(Array.isArray) ?? [];
};
const size = (v) => (Array.isArray(v) ? v.length : typeof v === 'number' ? v : undefined);
const idOf = (x) => (typeof x === 'object' && x ? first(x, 'id', 'department_id') : x);

export const project = (p) => ({
  id: p.id,
  name: p.name ?? '',
  client: p.client ?? '',
  color: p.color ?? '',
  odoo_project_id: p.odoo_project_id ?? null,
  odoo_project_name: p.odoo_project_name ?? '',
  departments: (first(p, 'departments', 'department_ids') ?? []).map(idOf),
  meetings: size(first(p, 'meetings_count', 'meeting_count', 'meetings')),
});
export const projectProgress = (x) => {
  const odoo = typeof x.odoo === 'object' && x.odoo ? x.odoo : x;
  return {
    project_id: first(x, 'project_id', 'id'),
    done: size(first(odoo, 'done', 'odoo_done', 'closed')),
    total: size(first(odoo, 'total', 'odoo_total', 'tasks')),
  };
};

export const department = (d) => ({
  id: d.id,
  name: d.name ?? '',
  color: d.color ?? '',
  members: size(first(d, 'members_count', 'member_count', 'members')),
});
export const role = (r) => ({
  id: r.id,
  name: r.name ?? '',
  description: r.description ?? '',
  color: r.color ?? '',
  is_manager: !!r.is_manager,
  permissions: Array.isArray(r.permissions) ? Object.fromEntries(r.permissions.map((k) => [k, true])) : (r.permissions ?? {}),
  members: size(first(r, 'members_count', 'member_count', 'members')),
  locked: !!first(r, 'locked', 'is_system', 'system', 'builtin'),
});
export const member = (m) => {
  const u = m.user ?? m;
  const own = first(m, 'departments') ?? (m.department_id ? [{ id: m.department_id, name: m.department_name, is_head: m.is_head }] : []);
  return {
    id: first(m, 'user_id') ?? first(u, 'id'),
    username: u.username ?? '',
    name: first(u, 'display_name', 'name', 'username') ?? '',
    role_id: first(m, 'role_id') ?? m.role?.id ?? null,
    role_name: first(m, 'role_name') ?? (typeof m.role === 'string' ? m.role : (m.role?.name ?? '')),
    departments: own.map((d) =>
      typeof d === 'object' ? { id: idOf(d), name: d.name ?? '', is_head: !!d.is_head } : { id: d, name: '', is_head: false },
    ),
    sees_all: !!m.sees_all,
    is_owner: !!m.is_owner,
  };
};
// The catalogue can be a flat list, a map, or groups of either.
export const permissionGroups = (r) => {
  const one = (x, key) =>
    typeof x === 'string'
      ? { key: key ?? x, label: x, help: '', choices: null }
      : {
          key: first(x, 'key', 'name', 'id') ?? key,
          label: first(x, 'label', 'title', 'name', 'key') ?? key,
          help: first(x, 'description', 'help') ?? '',
          choices: first(x, 'choices', 'options', 'scopes', 'values', 'levels') ?? null,
        };
  const many = (x) => (Array.isArray(x) ? x.map((y) => one(y)) : Object.entries(x ?? {}).map(([k, y]) => one(y, k)));
  const root = r?.permissions ?? r?.data ?? r?.groups ?? r ?? [];
  const inner = (g) => first(g, 'permissions', 'items', 'children');
  const rows = Array.isArray(root) ? root : Object.values(root);
  if (rows.some((g) => typeof g === 'object' && inner(g)))
    return rows.map((g) => ({ title: first(g, 'label', 'title', 'name', 'key') ?? '', items: many(inner(g)) }));
  if (!Array.isArray(root) && rows.length && rows.every(Array.isArray))
    return Object.entries(root).map(([title, items]) => ({ title, items: many(items) }));
  return [{ title: '', items: many(root) }];
};

// A list of names or a map of names becomes one map.
const asMap = (p) =>
  Array.isArray(p) ? Object.fromEntries(p.map((x) => [typeof x === 'string' ? x : first(x, 'key', 'name'), true])) : (p ?? {});
export const access = (r) => {
  const spaces = listOf({ list: r?.workspaces }, 'list').map((w) => ({
    id: first(w, 'id', 'workspace_id'),
    name: w.name ?? '',
    color: w.color ?? '',
    current: !!first(w, 'current', 'is_current'),
  }));
  const w = first(r, 'workspace', 'current', 'current_workspace');
  const now = typeof w === 'object' && w ? w : (spaces.find((x) => x.id === w || x.current) ?? {});
  return {
    workspaces: spaces.length ? spaces : now.id ? [now] : [],
    workspace: {
      ...now,
      name: now.name ?? '',
      color: now.color ?? '',
      odoo_enabled: first(now, 'odoo_enabled') ?? first(r, 'odoo_enabled') ?? true,
      managers_see_all: !!(first(now, 'managers_see_all') ?? first(r, 'managers_see_all')),
      owner_id: first(now, 'owner_id', 'owner_user_id') ?? null,
    },
    role: typeof r?.role === 'string' ? r.role : (r?.role?.name ?? ''),
    is_admin: !!(first(r, 'is_admin') ?? r?.role?.is_admin),
    permissions: asMap(first(r, 'permissions', 'can') ?? r?.role?.permissions),
  };
};

export const userEvent = (e) => ({
  at: first(e, 'at', 'created_at', 'time', 'date'),
  action: first(e, 'label', 'action', 'event', 'type') ?? '',
  by: first(e, 'by', 'by_name', 'actor', 'actor_name') ?? '',
  note: first(e, 'reason', 'note', 'detail', 'details') ?? '',
});

const NAMES = { google: 'Google', microsoft: 'Microsoft', zoom: 'Zoom', teams: 'Microsoft Teams', webex: 'Webex', fireflies: 'Fireflies' };
export const platforms = (r) => {
  const root = r?.platforms ?? r?.providers ?? r?.data ?? r;
  const rows = Array.isArray(root)
    ? root
    : Object.entries(root ?? {}).map(([k, v]) => (typeof v === 'object' && v ? { provider: k, ...v } : { provider: k, connected: !!v }));
  return rows.map((p) => {
    const provider = first(p, 'provider', 'key', 'id');
    return {
      provider,
      name: first(p, 'label', 'name') ?? NAMES[provider] ?? provider,
      connected: !!first(p, 'connected', 'is_connected'),
      available: first(p, 'configured', 'available', 'enabled') ?? true,
      account: first(p, 'account', 'email', 'account_email') ?? '',
      automatic: first(p, 'automatic', 'destination', 'auto_import') || null,
      error: p.error ?? '',
    };
  });
};
export const platformFile = (x) => ({
  id: String(first(x, 'file_id', 'id', 'recording_id') ?? ''),
  name: first(x, 'name', 'title', 'topic', 'filename') ?? '',
  at: first(x, 'created_at', 'start', 'start_time', 'date', 'modified_at'),
  bytes: first(x, 'size', 'bytes', 'file_size'),
  imported: !!first(x, 'imported', 'meeting_id'),
});
export const importJob = (j) => ({
  id: first(j, 'job_id', 'id'),
  name: first(j, 'name', 'title', 'filename', 'file_name', 'file_id') ?? '',
  provider: j.provider ?? '',
  status: j.status ?? '',
  error: j.error ?? '',
  at: first(j, 'created_at', 'at', 'updated_at'),
  meeting_id: j.meeting_id ?? null,
});
export const agendaItem = (e) => {
  const time = (v) => (typeof v === 'object' && v ? first(v, 'dateTime', 'date_time', 'date') : v);
  const place = first(e, 'location', 'where') ?? '';
  return {
    id: first(e, 'id', 'event_id') ?? `${e.title}${time(e.start)}`,
    title: first(e, 'title', 'summary', 'subject', 'name') ?? '',
    start: time(first(e, 'start', 'start_time', 'starts_at')),
    end: time(first(e, 'end', 'end_time', 'ends_at')),
    place: typeof place === 'object' ? (first(place, 'displayName', 'name') ?? '') : place,
    people: size(first(e, 'attendees', 'participants')),
    link: first(e, 'join_url', 'meeting_url', 'hangoutLink', 'url', 'link') ?? '',
  };
};

export const share = (s) => ({
  token: first(s, 'token', 'share_token', 'id'),
  expires_at: first(s, 'expires_at', 'expires', 'until') ?? null,
  include_transcript: !!s.include_transcript,
  created_at: s.created_at ?? null,
});
export const publicMeeting = (r) => {
  const m = r?.meeting ?? r ?? {};
  const s = typeof m.summary === 'object' && m.summary ? m.summary : { summary: m.summary };
  return {
    title: m.title ?? '',
    created_at: first(m, 'created_at', 'date'),
    duration: m.duration ?? null,
    expires_at: first(r, 'expires_at') ?? m.expires_at ?? null,
    summary: s.summary ?? '',
    decisions: s.decisions ?? m.decisions ?? [],
    open_questions: s.open_questions ?? [],
    tasks: s.action_items ?? m.action_items ?? m.tasks ?? [],
    segments: m.segments ?? m.transcript ?? [],
  };
};

// Search can return one list, or a list for each kind of result.
export const searchHits = (r) => {
  const root = r?.results ?? r?.data ?? r;
  const hit = (x, kind) => ({
    kind: x.kind ?? x.type ?? kind,
    meeting_id: first(x, 'meeting_id', 'id'),
    title: first(x, 'meeting_title', 'title') ?? '',
    text: first(x, 'text', 'snippet', 'excerpt', 'summary_excerpt', 'task') ?? '',
    speaker: x.speaker ?? '',
    time: x.time ?? '',
    start: x.start,
  });
  if (Array.isArray(root))
    return root.flatMap((x) =>
      Array.isArray(x.hits ?? x.matches)
        ? (x.hits ?? x.matches).map((y) => hit({ ...x, ...y, meeting_id: first(x, 'meeting_id', 'id') }))
        : hit(x),
    );
  return Object.entries(root ?? {}).flatMap(([kind, rows]) => (Array.isArray(rows) ? rows.map((x) => hit(x, kind)) : []));
};

const words = (x) => (typeof x === 'string' ? x : (first(x, 'text', 'decision', 'title', 'task') ?? ''));
export const digest = (r) => ({
  from: first(r, 'from', 'start', 'date_from', 'week_start'),
  to: first(r, 'to', 'end', 'date_to', 'week_end'),
  summary: typeof r?.summary === 'string' ? r.summary : (first(r, 'text', 'message') ?? ''),
  decisions: listOf({ list: first(r, 'decisions', 'key_decisions') }, 'list').map((d) => ({
    text: words(d),
    meeting_id: d?.meeting_id ?? null,
    meeting_title: d?.meeting_title ?? '',
  })),
});
export const monthCost = (r) => {
  const c = first(r, 'cost', 'month_cost', 'cost_this_month', 'costs');
  const n = typeof c === 'object' && c ? first(c, 'month', 'total', 'this_month', 'usd', 'amount') : c;
  return typeof n === 'number' ? n : undefined;
};

// Settings that live in the backend: { NAME: "value" }, or a list of fields.
export const appFields = (r) => {
  const root = r?.settings ?? r?.fields ?? r?.data ?? r ?? {};
  const rows = Array.isArray(root)
    ? root
    : Object.entries(root).map(([name, v]) => (typeof v === 'object' && v && !Array.isArray(v) ? { name, ...v } : { name, value: v }));
  return rows
    .filter((f) => first(f, 'name', 'key'))
    .map((f) => {
      const name = first(f, 'name', 'key');
      const secret = !!(f.secret ?? f.is_secret ?? /KEY|SECRET|TOKEN|PASSWORD/.test(name));
      return {
        name,
        label: f.label ?? name,
        help: first(f, 'help', 'description') ?? '',
        secret,
        isSet: !!(first(f, 'is_set', 'set', 'configured') ?? (secret && f.value)),
        value: secret ? '' : String(f.value ?? ''),
        choices: first(f, 'choices', 'options') ?? null,
      };
    });
};
export const costRows = (r) => {
  const out = [];
  const walk = (x, path) =>
    Object.entries(x ?? {}).forEach(([k, v]) => {
      if (v && typeof v === 'object') walk(v, [...path, k]);
      else out.push({ name: [...path, k].join(' ').replaceAll('_', ' '), value: v });
    });
  walk(r, []);
  return out;
};
export const terms = (r) => listOf(r, 'terms').map((x) => (typeof x === 'string' ? x : (x.term ?? '')));
export const address = (r) => (typeof r === 'string' ? r : (first(r, 'email', 'address', 'sender', 'from') ?? ''));
export const connectUrl = (r) =>
  typeof r === 'string' ? r : (first(r, 'url', 'authorize_url', 'authorization_url', 'auth_url', 'redirect_url') ?? '');
