// A small pretend backend, only for `npm run demo`. All names, meetings and numbers are invented.
// It keeps its data in memory: reload the page to start again.
import { KEYS, read } from '../app/saved.js';
import { ApiError } from './client.js';

const DAY = 864e5;
const ago = (days, hour = 11) => {
  const d = new Date(Date.now() - days * DAY);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};
const day = (days) => ago(-days).slice(0, 10);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 100;
const uid = () => String(++n);
const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

const S = (start, speaker, text, en, edited) => ({
  start,
  end: start + 18,
  speaker,
  text,
  raw: edited ? 'أنا هراجعها مع كريم' : text,
  edited: !!edited,
  en,
});
const LINES = [
  S(702, 'منى', 'نبدأ بصفحة الإجازات، مين هيتولاها؟', 'Let us start with the leave page. Who will take it?'),
  S(724, 'أحمد', 'هخلّص صفحة طلب الإجازة يوم الخميس.', 'I will finish the leave request page on Thursday.'),
  S(751, 'منى', 'ومين هيراجع الـ API قبل النشر؟', 'And who will review the API before we publish?'),
  S(768, 'سارة', 'أنا أراجعها مع كريم.', 'I will review it with Karim.', true),
  S(
    1110,
    'متحدث 4',
    'نربط نظام الحضور بجهاز البصمة الموجود، مش هنشتري جهاز جديد.',
    'We connect attendance to the fingerprint device we have. We will not buy a new one.',
  ),
  S(1132, 'منى', 'نجرّب في فرع المعادي الأول.', 'Let us try it in the Maadi branch first.'),
  S(1266, 'سارة', 'ولسه ماحددناش مين يوافق على إجازة مدير القسم.', 'And we have not decided who approves a department manager’s leave.'),
  S(1635, 'سارة', 'محتاجة سيناريو اختبار لشاشة الدخول.', 'I need a test scenario for the sign in screen.'),
  S(1900, 'كريم', 'بيئة الاختبار هتكون جاهزة يوم الاثنين.', 'The test environment will be ready on Monday.'),
];
const seg = (l) => ({ start: l.start, end: l.end, text: l.text, raw: l.raw, speaker: l.speaker, edited: l.edited });
const source = (m, i) => ({
  meeting_id: m.id,
  meeting_title: m.title,
  index: i,
  start: m.segments[i].start,
  time: clock(m.segments[i].start),
  text: m.segments[i].text,
  speaker: m.segments[i].speaker,
});

const base = (x) => ({
  error: null,
  progress_done: 14,
  progress_total: 14,
  has_video: false,
  context: '',
  segments: [],
  segments_en: null,
  translate_status: '',
  translate_error: null,
  notes: '',
  summary: null,
  analysis: null,
  chat: [],
  assignments: [],
  project_id: null,
  tags: [],
  diarize: true,
  owner_id: 1,
  owner_name: 'منى عادل',
  filename: 'recording.m4a',
  status: 'transcribed',
  ...x,
});
const T = (id, task, owner, odoo_user_id, due, time, manual) => ({ id, task, owner, odoo_user_id, due, time, manual: !!manual });

const meetings = [
  base({
    id: 'hr-review',
    title: 'مراجعة متطلبات نظام الموارد البشرية',
    created_at: ago(2),
    duration: 2532,
    project_id: 1,
    tags: ['HR', 'Odoo'],
    context: 'مراجعة متطلبات نظام الموارد البشرية مع فريق Odoo',
    segments: LINES.map(seg),
    notes: 'متابعة سارة قبل يوم الخميس.',
    summary: {
      summary:
        'اتفق الفريق على ربط نظام الحضور بجهاز البصمة الحالي، وتجربة النظام في فرع المعادي أولًا. ما زال شكل موافقة الإجازات لمديري الأقسام غير محدد.',
      topics: ['صفحة الإجازات', 'جهاز البصمة', 'اختبار الدخول'],
      decisions: ['استخدام جهاز البصمة الموجود.', 'تجربة النظام في فرع المعادي أولًا.'],
      action_items: [
        T('t1', 'إعداد صفحة طلب الإجازة', 'أحمد', 11, day(1), '12:04'),
        T('t2', 'ربط نظام الحضور بجهاز البصمة', null, null, null, '18:30'),
        T('t3', 'كتابة سيناريو اختبار الدخول', 'سارة', 12, day(4), '27:15'),
        T('t4', 'تجهيز بيئة الاختبار', 'كريم', 13, day(5), '31:40'),
        T('t5', 'إرسال نموذج الإجازات الحالي', 'منى', 14, day(-1), null, true),
      ],
      risks: ['تأخر توثيق الـ API قد يؤخر الربط.'],
      open_questions: ['من يوافق على إجازة مدير القسم؟', 'متى يبدأ تدريب فرع المعادي؟'],
      next_steps: ['اجتماع مراجعة بعد انتهاء صفحة الإجازات.'],
    },
    analysis: {
      requirements: [
        {
          id: 'r1',
          text: 'تسجيل الحضور من جهاز البصمة تلقائيًا',
          type: 'وظيفي',
          priority: 'أولوية عالية',
          clear: true,
          time: '18:30',
          evidence: 'نربط نظام الحضور بجهاز البصمة الموجود',
        },
        {
          id: 'r2',
          text: 'موافقة على إجازات مديري الأقسام',
          type: 'وظيفي',
          priority: 'أولوية متوسطة',
          clear: false,
          time: '21:06',
          evidence: 'ماحددناش مين يوافق على إجازة مدير القسم',
        },
      ],
      missing: [{ area: 'صلاحيات المستخدمين', why: 'لم يُذكر من يرى بيانات الموظفين.' }],
      unclear: [{ item: 'موافقة إجازات المديرين', question: 'من يوافق عليها؟' }],
      conflicts: [{ a: 'بداية يناير', b: 'بعد التدريب', time: '24:10' }],
      questions_to_ask: ['هل تُحسب الإجازات المرضية من الرصيد؟'],
    },
    assignments: [
      {
        task_id: 't4',
        task: 'تجهيز بيئة الاختبار',
        odoo_task_id: 881,
        odoo_task_url: 'https://odoo.example.com/task/881',
        assignee_name: 'كريم',
        assigned_by: 'منى عادل',
        assigned_at: ago(1),
        deadline: day(5),
        odoo_stage: 'قيد التنفيذ',
        odoo_closed: false,
        synced_at: ago(0, 9),
      },
    ],
  }),
  base({
    id: 'sprint',
    title: 'اجتماع Sprint Planning',
    created_at: ago(0, 10),
    duration: 2100,
    status: 'transcribing',
    progress_done: 9,
    progress_total: 15,
    filename: 'sprint.mp4',
    project_id: 2,
  }),
  base({
    id: 'design',
    title: 'متابعة التصميم',
    created_at: ago(3),
    duration: 1680,
    project_id: 2,
    segments: LINES.slice(0, 4).map(seg),
    summary: {
      summary: 'راجع الفريق شاشات الدخول والاجتماعات، واتفق على توحيد الأزرار والمسافات قبل بدء التطوير.',
      topics: ['Design'],
      decisions: ['توحيد الأزرار.', 'مسافات ثابتة.', 'البدء بالموبايل.'],
      action_items: [
        T('d1', 'مراجعة شاشة الدخول على الموبايل', 'منى', 14, day(0), '03:10'),
        T('d2', 'تجهيز ملف الألوان', 'سارة', 12, day(-2), '08:42'),
      ],
      risks: [],
      open_questions: [],
      next_steps: [],
    },
  }),
  base({
    id: 'odoo',
    title: 'مراجعة مشروع Odoo',
    created_at: ago(6),
    duration: 3060,
    project_id: 1,
    segments: LINES.slice(4).map(seg),
    summary: {
      summary: 'حدد الفريق خطوات نقل البيانات، وطلب نسخة تجريبية قبل الموعد النهائي.',
      topics: ['Migration'],
      decisions: ['نقل البيانات على مرحلتين.', 'نسخة تجريبية أولًا.'],
      action_items: [
        T('o1', 'تصدير بيانات الموظفين', 'كريم', 13, day(-4), '09:20'),
        T('o2', 'مراجعة الأسماء المكررة', null, null, day(3), '14:02'),
      ],
      risks: [],
      open_questions: ['من يوقع على النسخة التجريبية؟'],
      next_steps: [],
    },
    analysis: {
      requirements: [],
      missing: [],
      unclear: [{ item: 'حجم البيانات القديمة', question: 'كم سنة ننقل؟' }],
      conflicts: [],
      questions_to_ask: [],
    },
    assignments: [
      {
        task_id: 'o1',
        task: 'تصدير بيانات الموظفين',
        odoo_task_id: 870,
        odoo_task_url: 'https://odoo.example.com/task/870',
        assignee_name: 'كريم',
        assigned_by: 'منى عادل',
        assigned_at: ago(5),
        deadline: day(-4),
        odoo_stage: 'منتهية',
        odoo_closed: true,
        synced_at: ago(0, 9),
      },
    ],
  }),
  base({
    id: 'client',
    title: 'اجتماع العميل الأول',
    created_at: ago(7),
    duration: 1140,
    status: 'failed',
    error: 'تعذّر قراءة الصوت في الجزء 3.',
    progress_done: 2,
    progress_total: 5,
  }),
  base({
    id: 'quarter',
    title: 'تخطيط الربع القادم',
    created_at: ago(9),
    duration: 3780,
    segments: LINES.slice(0, 3).map(seg),
    summary: {
      summary: 'اتفق الفريق على ثلاث أولويات، وأجّل تطبيق الهاتف إلى الربع التالي.',
      topics: [],
      decisions: ['ثلاث أولويات فقط.'],
      action_items: [],
      risks: [],
      open_questions: [],
      next_steps: [],
    },
  }),
  base({ id: 'raw', title: 'اجتماع بدون ملخص', created_at: ago(11), duration: 900, segments: LINES.slice(5).map(seg) }),
];

// Copied for new meetings, so changing the first meeting does not change the next ones.
const SAMPLE = structuredClone({ summary: meetings[0].summary, analysis: meetings[0].analysis });

const users = [
  ['mona', 'منى عادل', 'admin', 14],
  ['ahmed', 'أحمد فؤاد', 'member', 11],
  ['sara', 'سارة حسن', 'member', 12],
  ['karim', 'كريم سامي', 'member', 13],
  ['laila', 'ليلى مراد', 'member', null],
].map(([username, display_name, role, odoo], i) => ({
  id: i + 1,
  username,
  display_name,
  role,
  is_active: i !== 4,
  created_at: ago(60 - i),
  must_change_password: false,
  odoo_user_id: odoo,
  odoo_user_name: odoo ? display_name : '',
  reset_requested_at: i === 2 ? ago(0, 8) : null,
  hold_until: null,
  status_reason: i === 4 ? 'إجازة طويلة' : '',
  last_login_at: i === 4 ? null : ago(i),
  odoo_login: '',
  odoo_key_set: false,
}));
const departments = [
  { id: 1, name: 'التقنية', color: '#3b4fa8' },
  { id: 2, name: 'الموارد البشرية', color: '#b4475a' },
  { id: 3, name: 'المبيعات', color: '#d98e04' },
];
const roles = [
  {
    id: 1,
    name: 'مدير',
    description: 'يدير مساحة العمل كلها',
    color: '#0b4f4e',
    is_manager: true,
    is_system: true,
    permissions: { 'meetings.create': true, 'meetings.delete': true, 'tasks.send': true, 'team.manage': true, 'settings.manage': true },
  },
  {
    id: 2,
    name: 'مدير قسم',
    description: 'يرى اجتماعات قسمه',
    color: '#d98e04',
    is_manager: true,
    permissions: { 'meetings.create': true, 'meetings.delete': true, 'tasks.send': true },
  },
  {
    id: 3,
    name: 'عضو',
    description: '',
    color: '#62748e',
    is_manager: false,
    permissions: { 'meetings.create': true, 'tasks.send': true },
  },
  { id: 4, name: 'مشاهد', description: 'يقرأ فقط', color: '#6b7f2a', is_manager: false, permissions: {} },
];
const members = users.map((u, i) => ({
  user_id: u.id,
  username: u.username,
  display_name: u.display_name,
  role_id: [1, 2, 3, 3, 4][i],
  departments: [[1, 2], [1], [2], [1], [3]][i].map((d) => ({ id: d, name: departments[d - 1].name, is_head: i === 1 })),
  sees_all: i === 0,
  is_owner: i === 0,
}));
let projects = [
  {
    id: 1,
    name: 'نظام الموارد البشرية',
    client: 'شركة النيل',
    color: '#0b4f4e',
    odoo_project_id: 5,
    odoo_project_name: 'تطوير نظام الموارد البشرية',
    departments: [1, 2],
  },
  {
    id: 2,
    name: 'تطبيق العملاء 2.0',
    client: 'شركة النيل',
    color: '#3b4fa8',
    odoo_project_id: null,
    odoo_project_name: '',
    departments: [1],
  },
  { id: 3, name: 'توسّع الإسكندرية', client: '', color: '#d98e04', odoo_project_id: null, odoo_project_name: '', departments: [3] },
];
const spaces = [
  { id: 1, name: 'شركة النيل', color: '#0b4f4e', current: true },
  { id: 2, name: 'مشاريع جانبية', color: '#7a4e9c', current: false },
];
const space = { id: 1, name: 'شركة النيل', color: '#0b4f4e', odoo_enabled: true, managers_see_all: false, owner_id: 1 };
const odoo = { url: 'https://odoo.example.com', db: 'nile', username: 'dawwin@example.com', api_key_set: true, langfuse_configured: false };
let glossary = ['Odoo', 'API', 'Sprint', 'جهاز البصمة', 'فرع المعادي'];
const app = {
  TRANSCRIBE_MODEL: { value: 'default', description: 'The model that writes the transcript' },
  SUMMARY_LANGUAGE: { value: 'ar', choices: ['ar', 'en'] },
  OPENAI_API_KEY: { secret: true, is_set: true },
};
const apps = [
  {
    provider: 'google',
    name: 'Google',
    connected: true,
    email: 'mona@example.com',
    automatic: { project_id: null, department_id: null, diarize: true, insights: true },
  },
  { provider: 'microsoft', name: 'Microsoft', connected: false },
  { provider: 'zoom', name: 'Zoom', connected: false },
];
const files = [
  { id: 'f1', name: 'Weekly sync.mp4', created_at: ago(1), size: 184e6 },
  { id: 'f2', name: 'اتصال مع العميل.m4a', created_at: ago(2), size: 31e6 },
  { id: 'f3', name: 'Retro.mp4', created_at: ago(8), size: 96e6, meeting_id: 'design' },
];
const imports = [
  { job_id: 'j1', provider: 'google', name: 'Retro.mp4', status: 'done', created_at: ago(8), meeting_id: 'design' },
  { job_id: 'j2', provider: 'google', name: 'Kickoff.mp4', status: 'failed', error: 'انتهت صلاحية الرابط.', created_at: ago(5) },
];
let shares = [];
const ODOO_USERS = [
  [11, 'أحمد فؤاد', 'ahmed'],
  [12, 'سارة حسن', 'sara'],
  [13, 'كريم سامي', 'karim'],
  [14, 'منى عادل', 'mona'],
  [15, 'يوسف نبيل', 'youssef'],
].map(([id, name, l]) => ({ id, name, login: `${l}@example.com` }));

const find = (rows, id, key = 'id') => {
  const x = rows.find((r) => String(r[key]) === String(id));
  if (!x) throw new ApiError(404, 'Not found');
  return x;
};
const item = (m) => ({
  id: m.id,
  title: m.title,
  filename: m.filename,
  status: m.status,
  error: m.error,
  progress_done: m.progress_done,
  progress_total: m.progress_total,
  duration: m.duration,
  has_video: m.has_video,
  created_at: m.created_at,
  summary_excerpt: m.summary?.summary ?? '',
  action_items: m.summary?.action_items.length ?? 0,
  open_action_items: m.summary?.action_items.filter((t) => !m.assignments.find((a) => a.task_id === t.id)?.odoo_closed).length ?? 0,
  has_summary: !!m.summary,
  decisions: m.summary?.decisions.length ?? 0,
  requirements: m.analysis?.requirements.length ?? 0,
  unclear: m.analysis?.unclear.length ?? 0,
  speakers: new Set(m.segments.map((s) => s.speaker)).size,
  has_notes: !!m.notes,
  chat_count: m.chat.length,
  chat_preview: '',
  project_id: m.project_id,
  tags: m.tags,
  owner_id: 1,
  owner_name: m.owner_name,
});
const taskRows = () =>
  meetings.flatMap((m) =>
    (m.summary?.action_items ?? []).map((t) => {
      const a = m.assignments.find((x) => x.task_id === t.id);
      return {
        task_id: t.id,
        meeting_id: m.id,
        meeting_title: m.title,
        project_id: m.project_id,
        meeting_date: m.created_at,
        task: t.task,
        owner: t.owner,
        owner_odoo_user_id: t.odoo_user_id,
        due: t.due,
        time: t.time,
        assigned: !!a,
        odoo_task_id: a?.odoo_task_id ?? null,
        odoo_task_url: a?.odoo_task_url ?? null,
        assignee_name: a?.assignee_name ?? null,
        assigned_by: a?.assigned_by ?? null,
        assigned_at: a?.assigned_at ?? null,
        deadline: a?.deadline ?? null,
        odoo_closed: a?.odoo_closed ?? null,
        odoo_stage: a?.odoo_stage ?? null,
        synced_at: a?.synced_at ?? null,
      };
    }),
  );
const ready = (m) => {
  const from = SAMPLE;
  Object.assign(m, {
    status: 'transcribed',
    duration: m.duration ?? 1500,
    segments: LINES.slice(0, 5).map(seg),
    summary: {
      ...structuredClone(from.summary),
      action_items: [
        T(uid(), 'إعداد صفحة طلب الإجازة', 'أحمد', 11, day(2), '12:04'),
        T(uid(), 'ربط نظام الحضور بجهاز البصمة', null, null, null, '18:30'),
      ],
    },
    analysis: structuredClone(from.analysis),
  });
};
const work = (m) => {
  m.status = 'transcribing';
  m.progress_done = 0;
  const step = setInterval(() => {
    m.progress_done += 2;
    if (m.progress_done >= m.progress_total) {
      clearInterval(step);
      ready(m);
    }
  }, 1500);
};
const newMeeting = (title, f) => {
  const m = base({
    id: uid(),
    title,
    created_at: new Date().toISOString(),
    duration: null,
    filename: f?.name ?? title,
    context: f?.context ?? '',
    project_id: f?.project_id ? +f.project_id : null,
  });
  meetings.unshift(m);
  work(m);
  return m;
};
// A silent recording of the right length, so the player works.
const silence = (seconds) => {
  const rate = 3000,
    size = seconds * rate,
    b = new Uint8Array(44 + size).fill(128),
    v = new DataView(b.buffer);
  const word = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF');
  v.setUint32(4, 36 + size, true);
  word(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  word(36, 'data');
  v.setUint32(40, size, true);
  return new Blob([b], { type: 'audio/wav' });
};

const R = [];
const on = (method, path, fn) => R.push([method, new RegExp(`^${path.replace(/:\w+/g, '([^/]+)')}$`), fn]);

// Sign in with the username `member` to see the app as someone who is not an admin.
let me = read(KEYS.session) === 'demo-member' ? users[3] : users[0];
const ADMIN_ONLY =
  /^(?:(?:GET|POST|PUT|DELETE) \/(?:auth\/users|roles|departments|members|permissions|settings\/app|settings\/costs|odoo\/settings)|(?:POST|PUT|DELETE) \/(?:workspaces(?!\/\w+\/switch)|projects|odoo\/test)|PUT \/settings\/glossary)/;
on('POST', '/auth/login', ({ body }) => {
  if (!body.username || body.password === 'wrong') throw new ApiError(401, 'اسم المستخدم أو كلمة المرور غير صحيحة.');
  me = body.username === 'member' ? users[3] : users[0];
  return { token: me === users[0] ? 'demo' : 'demo-member', user: me };
});
on('POST', '/auth/password-reset-requests', () => ({ message: 'ok' }));
on('GET', '/auth/me', () => me);
on('PUT', '/auth/me/password', ({ body }) => {
  if (body.old_password === 'wrong') throw new ApiError(400, 'كلمة المرور الحالية غير صحيحة.');
  return Object.assign(me, { must_change_password: false });
});
on('PUT', '/auth/me/odoo-key', ({ body }) => Object.assign(me, { odoo_login: body.login, odoo_key_set: true }));
on('DELETE', '/auth/me/odoo-key', () => Object.assign(me, { odoo_login: '', odoo_key_set: false }));
on('GET', '/auth/users', () => ({ count: users.length, data: users }));
on('POST', '/auth/users', ({ body }) => {
  if (users.some((u) => u.username === body.username)) throw new ApiError(409, 'اسم المستخدم مستخدم من قبل.');
  const u = {
    ...users[1],
    ...body,
    id: +uid(),
    display_name: body.display_name || body.username,
    is_active: true,
    must_change_password: true,
    last_login_at: null,
    reset_requested_at: null,
    created_at: new Date().toISOString(),
  };
  users.push(u);
  members.push({ user_id: u.id, username: u.username, display_name: u.display_name, role_id: 3, departments: [], sees_all: false });
  return { ...u, temporary_password: 'demo-1234' };
});
on('POST', '/auth/users/:id/reset-password', ({ p }) => ({
  ...Object.assign(find(users, p[0]), { reset_requested_at: null }),
  temporary_password: 'demo-5678',
}));
on('POST', '/auth/users/:id/status', ({ p, body }) =>
  Object.assign(find(users, p[0]), { hold_until: body.until, status_reason: body.reason }),
);
on('GET', '/auth/users/:id/history', () => ({
  history: [
    { at: ago(3), action: 'تسجيل دخول', by: '' },
    { at: ago(20), action: 'تغيير الدور', by: 'منى عادل' },
    { at: ago(60), action: 'إنشاء الحساب', by: 'منى عادل' },
  ],
}));
on('PUT', '/auth/users/:id', ({ p, body }) => {
  const { clear_odoo_user, ...rest } = body;
  return Object.assign(find(users, p[0]), rest, clear_odoo_user && { odoo_user_id: null, odoo_user_name: '' });
});
on('DELETE', '/auth/users/:id', ({ p }) => {
  const u = find(users, p[0]);
  users.splice(users.indexOf(u), 1);
  members.splice(
    members.findIndex((m) => m.user_id === u.id),
    1,
  );
  return u;
});

on('POST', '/meetings', ({ body }) => newMeeting(body.file.name.replace(/\.\w+$/, ''), { ...body, name: body.file.name }));
on('GET', '/meetings', ({ query = {} }) => {
  const all = meetings.filter(
    (m) =>
      (!query.q || m.title.toLowerCase().includes(query.q.toLowerCase())) &&
      (!query.project_id || m.project_id === +query.project_id) &&
      (!query.status || m.status === query.status) &&
      (!query.date_from || m.created_at.slice(0, 10) >= query.date_from) &&
      (!query.date_to || m.created_at.slice(0, 10) <= query.date_to),
  );
  const at = query.offset || 0,
    page = all.slice(at, query.limit ? at + +query.limit : undefined);
  return { count: page.length, total: all.length, limit: query.limit ?? null, offset: at, data: page.map(item) };
});
on('GET', '/meetings/:id', ({ p }) => find(meetings, p[0]));
on('DELETE', '/meetings/:id', ({ p }) => {
  const m = find(meetings, p[0]);
  meetings.splice(meetings.indexOf(m), 1);
  return { message: 'deleted', deleted: item(m) };
});
on('PATCH', '/meetings/:id', ({ p, body }) => {
  const { clear_project, ...rest } = body;
  return Object.assign(find(meetings, p[0]), rest, clear_project && { project_id: null });
});
on('GET', '/meetings/:id/media', ({ p }) => silence(find(meetings, p[0]).duration || 60));
on('PUT', '/meetings/:id/speakers', ({ p, body }) => {
  const m = find(meetings, p[0]);
  for (const s of [...m.segments, ...(m.segments_en ?? [])]) s.speaker = body.renames[s.speaker] ?? s.speaker;
  return m;
});
on('PATCH', '/meetings/:id/segments/:i', ({ p, body }) => {
  const m = find(meetings, p[0]);
  Object.assign(m.segments[p[1]], { text: body.text, edited: true });
  return m;
});
on('PUT', '/meetings/:id/notes', ({ p, body }) => Object.assign(find(meetings, p[0]), body));
on('POST', '/meetings/:id/action-items', ({ p, body }) => {
  const m = find(meetings, p[0]);
  m.summary ??= { summary: '', topics: [], decisions: [], action_items: [], risks: [], open_questions: [], next_steps: [] };
  m.summary.action_items.push({ ...T(uid()), time: null, ...body, manual: true });
  return m;
});
on('PATCH', '/meetings/:id/action-items/:ref', ({ p, body }) => {
  const m = find(meetings, p[0]),
    { clear_odoo_user, ...rest } = body;
  Object.assign(find(m.summary.action_items, p[1]), rest, clear_odoo_user && { odoo_user_id: null });
  return m;
});
on('DELETE', '/meetings/:id/action-items/:ref', ({ p }) => {
  const m = find(meetings, p[0]);
  m.summary.action_items = m.summary.action_items.filter((t) => t.id !== p[1]);
  return m;
});
on('POST', '/meetings/:id/summary', async ({ p }) => {
  await wait(1200);
  const m = find(meetings, p[0]);
  m.summary = {
    ...structuredClone(SAMPLE.summary),
    action_items: m.summary?.action_items ?? [T(uid(), 'كتابة سيناريو اختبار الدخول', 'سارة', 12, day(4), '27:15')],
  };
  return m;
});
on('POST', '/meetings/:id/analysis', async ({ p }) => {
  await wait(1200);
  const m = find(meetings, p[0]);
  m.analysis = structuredClone(SAMPLE.analysis);
  return m;
});
on('POST', '/meetings/:id/ask', async ({ p, body }) => {
  await wait(900);
  const m = find(meetings, p[0]);
  const hit = m.segments
    .map((s, i) => [s, i])
    .filter(([s]) => body.question.split(/\s+/).some((w) => w.length > 3 && s.text.includes(w.replace(/[؟?]/g, ''))));
  const sources = hit.slice(0, 3).map(([, i]) => source(m, i));
  const answer = sources.length
    ? 'قرر الفريق الاستمرار بجهاز البصمة الموجود وربطه بنظام الحضور، على أن تبدأ التجربة في فرع المعادي.'
    : 'لم أجد هذا في كلام الاجتماع.';
  m.chat.push({ role: 'user', text: body.question, sources: [] }, { role: 'assistant', text: answer, sources });
  return { answer, sources, chat: m.chat };
});
on('DELETE', '/meetings/:id/chat', ({ p }) => Object.assign(find(meetings, p[0]), { chat: [] }));
on('POST', '/meetings/:id/retry', ({ p }) => {
  const m = find(meetings, p[0]);
  m.error = null;
  work(m);
  return m;
});
on('POST', '/meetings/:id/translate', ({ p }) => {
  const m = find(meetings, p[0]);
  m.translate_status = 'translating';
  setTimeout(
    () =>
      Object.assign(m, {
        translate_status: 'done',
        segments_en: m.segments.map((s) => ({ ...s, text: LINES.find((l) => l.start === s.start)?.en ?? s.text })),
      }),
    2500,
  );
  return m;
});
on('GET', '/meetings/:id/export', ({ p }) => {
  const m = find(meetings, p[0]);
  return new Blob(
    [`# ${m.title}\n\n${m.summary?.summary ?? ''}\n\n${m.segments.map((s) => `[${clock(s.start)}] ${s.speaker}: ${s.text}`).join('\n')}\n`],
    { type: 'text/plain' },
  );
});

on('GET', '/odoo/settings', () => odoo);
on('PUT', '/odoo/settings', ({ body }) => {
  const { api_key, ...rest } = body;
  return Object.assign(odoo, rest, api_key && { api_key_set: true });
});
on('POST', '/odoo/test', async () => {
  await wait(700);
  return { ok: true, server_version: '19.0', uid: 14, error: '' };
});
on('GET', '/odoo/projects', () => ({
  count: 2,
  data: [
    { id: 5, name: 'تطوير نظام الموارد البشرية' },
    { id: 6, name: 'تطبيق العملاء' },
  ],
}));
on('GET', '/odoo/users', () => ({ count: ODOO_USERS.length, data: ODOO_USERS }));
let tries = 0;
on('POST', '/odoo/assign/:id', async ({ p, body }) => {
  await wait(1000);
  const m = find(meetings, p[0]);
  // The first task without an owner fails once, to show how the page handles it.
  const send_results = body.items.map((t) => {
    if (!t.odoo_user_id && !tries++)
      return {
        task_id: t.task_id,
        task: t.task,
        ok: false,
        error: 'Odoo: assignee is required in this project.',
        odoo_task_id: null,
        odoo_task_url: null,
      };
    const id = +uid() + 800;
    m.assignments.push({
      task_id: t.task_id,
      task: t.task,
      odoo_task_id: id,
      odoo_task_url: `https://odoo.example.com/task/${id}`,
      assignee_name: t.assignee_name,
      assigned_by: 'منى عادل',
      assigned_at: new Date().toISOString(),
      deadline: t.due,
      odoo_stage: 'جديدة',
      odoo_closed: false,
      synced_at: null,
    });
    return {
      task_id: t.task_id,
      task: t.task,
      ok: true,
      error: '',
      odoo_task_id: id,
      odoo_task_url: `https://odoo.example.com/task/${id}`,
    };
  });
  return { ...m, send_results };
});
on('DELETE', '/odoo/assign/:id', ({ p, query }) => {
  const m = find(meetings, p[0]);
  m.assignments = m.assignments.filter((a) => a.task_id !== query.task_id);
  return m;
});
on('POST', '/odoo/task-drafts', async ({ body }) => {
  await wait(900);
  const m = find(meetings, body.meeting_id);
  return {
    drafts: m.summary.action_items
      .filter((t) => body.task_ids.includes(t.id))
      .map((t) => ({
        task_id: t.id,
        task: t.task,
        ai: true,
        markdown: `${t.task}.\nالمتطلبات: رصيد الإجازات، تاريخ البداية والنهاية.\nالمصدر: ${t.time ? `الدقيقة ${t.time} من الاجتماع` : m.title}.`,
      })),
  };
});
on('POST', '/odoo/tasks/sync', async () => {
  await wait(900);
  return { synced: 2 };
});
on('GET', '/odoo/project-progress', () => ({ projects: [{ project_id: 1, done: 14, total: 22 }] }));
on('GET', '/odoo/sender', () => ({ email: 'dawwin@example.com' }));
on('GET', '/odoo/users/:id/email', ({ p }) => ({ email: find(ODOO_USERS, p[0]).login }));
on('POST', '/odoo/send-email', () => ({ ok: true }));
on('POST', '/odoo/send-chat', () => ({ ok: true }));

on('GET', '/dashboard/tasks', () => ({ count: taskRows().length, data: taskRows() }));
on('GET', '/dashboard/overview', () => ({ month_cost: 3.4 }));
on('GET', '/dashboard/digest', () => ({
  from: ago(7),
  to: ago(0),
  summary: 'أسبوع عن الموارد البشرية والتصميم. أغلب القرارات خاصة بجهاز البصمة وبداية التجربة.',
  decisions: meetings
    .slice(0, 4)
    .flatMap((m) => (m.summary?.decisions ?? []).slice(0, 2).map((text) => ({ text, meeting_id: m.id, meeting_title: m.title }))),
}));

on('GET', '/settings/glossary', () => ({ terms: glossary }));
on('PUT', '/settings/glossary', ({ body }) => ({ terms: (glossary = body.terms) }));
on('POST', '/settings/glossary/terms', ({ body }) => ({ terms: (glossary = [...new Set([...glossary, body.term])]) }));
on('GET', '/settings/costs', () => ({ transcription_per_minute: 0.006, summary_per_1000_words: 0.002 }));
on('GET', '/settings/app', () => app);
on('PUT', '/settings/app', ({ body }) => {
  for (const [k, v] of Object.entries(body)) {
    if (k.startsWith('clear_')) app[k.slice(6)].is_set = false;
    else if (app[k].secret) app[k].is_set ||= !!v;
    else app[k].value = v;
  }
  return app;
});

on('GET', '/projects', () => ({
  projects: projects.map((p) => ({ ...p, meetings_count: meetings.filter((m) => m.project_id === p.id).length })),
}));
on('POST', '/projects', ({ body }) => {
  const p = { ...body, id: +uid(), departments: body.departments ?? [] };
  projects.push(p);
  return p;
});
on('PUT', '/projects/:id', ({ p, body }) => Object.assign(find(projects, p[0]), body));
on('DELETE', '/projects/:id', ({ p }) => {
  projects = projects.filter((x) => x.id !== +p[0]);
  meetings.forEach((m) => m.project_id === +p[0] && (m.project_id = null));
  return { ok: true };
});
on('PUT', '/projects/:id/departments', ({ p, body }) => Object.assign(find(projects, p[0]), body));
on('GET', '/search', ({ query }) => {
  const q = query.q.toLowerCase(),
    pool = meetings.filter((m) => !query.project_id || m.project_id === +query.project_id);
  return {
    meetings: pool
      .filter((m) => m.title.toLowerCase().includes(q))
      .map((m) => ({ meeting_id: m.id, meeting_title: m.title, text: m.summary?.summary ?? '' })),
    transcript: pool
      .flatMap((m) => m.segments.map((s, i) => [s, i, m]))
      .filter(([s]) => s.text.toLowerCase().includes(q))
      .map(([, i, m]) => source(m, i)),
    tasks: taskRows()
      .filter((t) => t.task.toLowerCase().includes(q) && pool.some((m) => m.id === t.meeting_id))
      .map((t) => ({ meeting_id: t.meeting_id, meeting_title: t.meeting_title, text: t.task, time: t.time })),
  };
});
on('POST', '/ask', async ({ body }) => {
  await wait(1000);
  const m = meetings.find((x) => x.id === 'hr-review');
  const known = m && /بصمة|حضور|معادي|إجاز|fingerprint|leave/i.test(body.question);
  return known
    ? {
        answer: 'قرر الفريق الاستمرار بجهاز البصمة الموجود وربطه بنظام الحضور، على أن تبدأ التجربة في فرع المعادي.',
        sources: [source(m, 4), source(m, 5)],
        meetings_searched: meetings.length,
      }
    : { answer: '', sources: [], meetings_searched: meetings.length };
});
on('POST', '/meetings/:id/shares', ({ p, body }) => {
  const s = {
    token: `demo-${uid()}`,
    meeting_id: p[0],
    include_transcript: body.include_transcript,
    created_at: new Date().toISOString(),
    expires_at: body.days ? ago(-body.days) : null,
  };
  shares.push(s);
  return s;
});
on('GET', '/meetings/:id/shares', ({ p }) => ({ shares: shares.filter((s) => s.meeting_id === p[0]) }));
on('DELETE', '/shares/:token', ({ p }) => {
  shares = shares.filter((s) => s.token !== p[0]);
  return { ok: true };
});
on('GET', '/public/shares/:token', ({ p }) => {
  if (p[0] === 'expired') throw new ApiError(404, 'Not found');
  const m = meetings.find((x) => x.id === 'hr-review');
  return { title: m.title, created_at: m.created_at, duration: m.duration, summary: m.summary, segments: m.segments, expires_at: ago(-7) };
});

on('GET', '/access/me', () => {
  const r = roles.find((x) => x.id === (me === users[0] ? 1 : 3));
  return {
    workspaces: spaces,
    workspace: space,
    role: { name: me === users[0] ? 'مديرة مشاريع' : r.name, is_manager: r.is_manager },
    permissions: r.permissions,
  };
});
on('GET', '/permissions', () => ({
  groups: [
    {
      label: 'الاجتماعات والمهام',
      permissions: [
        { key: 'meetings.create', label: 'إضافة اجتماع' },
        { key: 'meetings.delete', label: 'حذف اجتماع' },
        { key: 'tasks.send', label: 'إرسال المهام إلى Odoo' },
      ],
    },
    {
      label: 'الإدارة',
      permissions: [
        { key: 'team.manage', label: 'إدارة الفريق' },
        { key: 'settings.manage', label: 'تغيير الإعدادات' },
      ],
    },
  ],
}));
on('POST', '/workspaces', ({ body }) => {
  const w = { id: +uid(), ...body, current: false };
  spaces.push(w);
  return w;
});
on('POST', '/workspaces/:id/switch', () => ({ ok: true }));
on('PUT', '/workspaces/current', ({ body }) => {
  Object.assign(spaces[0], { name: body.name ?? space.name, color: body.color ?? space.color });
  return Object.assign(space, body);
});
on('PUT', '/workspaces/current/owner', ({ body }) => {
  members.forEach((m) => (m.is_owner = m.user_id === body.user_id));
  return Object.assign(space, { owner_id: body.user_id });
});
const crud = (path, rows, count) => {
  on('GET', path, () => rows.map((r) => ({ ...r, members_count: members.filter((m) => count(m, r)).length })));
  on('POST', path, ({ body }) => (rows.push({ id: +uid(), ...body }), rows.at(-1)));
  on('PUT', `${path}/:id`, ({ p, body }) => Object.assign(find(rows, p[0]), body));
  on('DELETE', `${path}/:id`, ({ p, query }) => {
    const r = find(rows, p[0]);
    if (query?.move_to) members.forEach((m) => m.role_id === r.id && (m.role_id = +query.move_to));
    rows.splice(rows.indexOf(r), 1);
    return { ok: true };
  });
};
crud('/roles', roles, (m, r) => m.role_id === r.id);
crud('/departments', departments, (m, d) => m.departments.some((x) => x.id === d.id));
on('GET', '/members', () => ({ members }));
on('POST', '/members', ({ body }) => {
  const u = {
    user_id: +uid(),
    username: body.username,
    display_name: body.username,
    role_id: body.role_id,
    departments: [],
    sees_all: false,
  };
  members.push(u);
  return u;
});
on('PUT', '/members/:id', ({ p, body }) => {
  const m = find(members, p[0], 'user_id');
  if (body.departments) body.departments = body.departments.map((d) => ({ ...d, name: find(departments, d.id).name }));
  return Object.assign(m, body);
});
on('DELETE', '/members/:id', ({ p }) => {
  members.splice(members.indexOf(find(members, p[0], 'user_id')), 1);
  return { ok: true };
});

on('GET', '/platforms', () => ({ platforms: apps }));
on('POST', '/platforms/:p/connect', () => ({ url: '/platform-callback.html?code=demo&state=demo' }));
on('POST', '/platforms/:p/confirm', ({ p }) => Object.assign(find(apps, p[0], 'provider'), { connected: true, email: 'mona@example.com' }));
on('DELETE', '/platforms/:p', ({ p }) => Object.assign(find(apps, p[0], 'provider'), { connected: false, automatic: null, email: '' }));
on('GET', '/platforms/:p/agenda', ({ p }) => {
  if (p[0] !== 'google') return [];
  return {
    events: [
      { id: 'e1', title: 'مراجعة التصميم', start: ago(0, 13), end: ago(0, 14), location: 'Google Meet', attendees: [1, 2, 3, 4, 5] },
      { id: 'e2', title: 'متابعة أسبوعية مع العميل', start: ago(0, 16), end: ago(0, 17), location: 'مقر الشركة', attendees: [1, 2, 3] },
    ],
  };
});
on('GET', '/platforms/:p/items', () => ({ items: files }));
on('POST', '/platforms/:p/import', ({ body }) =>
  newMeeting(find(files, body.file_id).name.replace(/\.\w+$/, ''), { ...body, name: 'import' }),
);
on('POST', '/platforms/:p/queue', ({ p, body }) => {
  const f = find(files, body.file_id),
    m = newMeeting(f.name.replace(/\.\w+$/, ''), body);
  imports.unshift({ job_id: uid(), provider: p[0], name: f.name, status: 'done', created_at: new Date().toISOString(), meeting_id: m.id });
  return { ok: true };
});
on('PUT', '/platforms/:p/automatic', ({ p, body }) => Object.assign(find(apps, p[0], 'provider'), { automatic: body }));
on('GET', '/platforms/imports/history', () => ({ imports }));
on('POST', '/platforms/imports/:id/retry', ({ p }) =>
  Object.assign(find(imports, p[0], 'job_id'), { status: 'done', error: '', meeting_id: 'design' }),
);

export async function answer(method, path, { body, query, as } = {}) {
  await wait(180);
  if (me !== users[0] && ADMIN_ONLY.test(`${method} ${path}`)) throw new ApiError(403, 'Not allowed');
  for (const [m, re, fn] of R) {
    const hit = m === method && re.exec(path);
    if (hit) {
      const r = await fn({ p: hit.slice(1).map(decodeURIComponent), body, query });
      return as === 'blob' || r === null ? r : structuredClone(r);
    }
  }
  throw new ApiError(404, `The demo has no answer for ${method} ${path}`);
}
