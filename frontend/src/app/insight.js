// What the numbers mean. Every page counts tasks with these functions, so the same task has the same state everywhere.
import { asDate, isoDate } from './dates.js';

const DAY = 864e5;
const midnight = (d) => new Date(d).setHours(0, 0, 0, 0);
export const daysBetween = (a, b) => Math.round((midnight(b) - midnight(a)) / DAY);

// ---------- Dates said in the meeting
// "Today" said on 1 December means 1 December, not the day someone reads it.
const plain = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[\u064b-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
const WEEKDAYS = [
  ['الاحد', 'الحد', 'sunday'],
  ['الاثنين', 'الاتنين', 'monday'],
  ['الثلاثاء', 'التلات', 'الثلاثا', 'tuesday'],
  ['الاربعاء', 'الاربع', 'wednesday'],
  ['الخميس', 'thursday'],
  ['الجمعه', 'friday'],
  ['السبت', 'saturday'],
];
// Gives "2026-12-01", or "" when the words are not clear enough to guess.
export function whenSaid(words, meetingDate) {
  if (!words || !meetingDate) return '';
  const said = plain(words)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const has = (...all) => all.some((w) => said.includes(w));
  if (has('مش', 'مو', 'ليس', 'not', 'كل', 'every')) return '';
  const base = new Date(meetingDate);
  if (Number.isNaN(+base)) return '';
  const plus = (n) => isoDate(new Date(base.getFullYear(), base.getMonth(), base.getDate() + n));
  const tomorrow = has('بكره', 'بكرا', 'غدا', 'tomorrow');
  if (tomorrow) return plus(has('بعد', 'after') ? 2 : 1);
  if (has('النهارده', 'انهارده', 'النهارد', 'اليوم', 'today', 'tonight')) return plus(0);
  if (has('يومين')) return plus(2);
  const day = WEEKDAYS.findIndex((names) => has(...names));
  if (day >= 0) return plus((day - base.getDay() + 7) % 7 || 7);
  if (has('الاسبوع', 'week') && has('الجاي', 'القادم', 'المقبل', 'next')) return plus(7);
  return '';
}
// Turns the words into a date and keeps the words in "said".
export function readDue(due, meetingDate) {
  if (!due || asDate(due)) return { due: due || null, said: '' };
  return { due: whenSaid(due, meetingDate) || due, said: due };
}
export const readTask = (x) => ({ ...x, ...readDue(x.due, x.meeting_date) });

// ---------- The state of a task: exactly one, the most urgent first
export const STATES = ['late', 'nobody', 'nodate', 'ready', 'done'];
export const STATE_NAMES = { late: 'sLate', nobody: 'sNobody', nodate: 'sNoDate', ready: 'sReady', done: 'sDone' };
export const colourOf = (state) => `var(--s-${state})`;
export function stateOf(x) {
  if (x.odoo_closed) return 'done';
  const d = asDate(x.due);
  if (d && +d < midnight(Date.now())) return 'late';
  if (!x.owner) return 'nobody';
  return x.due ? 'ready' : 'nodate';
}
export const health = (tasks) => {
  const out = Object.fromEntries(STATES.map((s) => [s, 0]));
  for (const x of tasks) out[stateOf(x)]++;
  return out;
};
export const isOpen = (x) => !x.odoo_closed;

// Open tasks of each person, the busiest first. People without tasks are not in the list.
export function byPerson(tasks) {
  const people = new Map();
  for (const x of tasks) {
    if (!x.owner) continue;
    const p = people.get(x.owner) ?? { name: x.owner, tasks: [] };
    p.tasks.push(x);
    people.set(x.owner, p);
  }
  return [...people.values()].sort(
    (a, b) => b.tasks.filter(isOpen).length - a.tasks.filter(isOpen).length || b.tasks.length - a.tasks.length,
  );
}

// ---------- Groups for the task lists: [{ key, rows }]
const DUE = ['late', 'today', 'week', 'later', 'none'];
const dueGroup = (x) => {
  const d = asDate(x.due);
  if (!d) return x.due ? 'later' : 'none';
  const n = daysBetween(Date.now(), d);
  return n < 0 && isOpen(x) ? 'late' : n <= 0 ? 'today' : n <= 7 ? 'week' : 'later';
};
export const GROUPS = { state: 'gState', person: 'gPerson', meeting: 'gMeeting', due: 'gDue' };
export function groupTasks(rows, by) {
  const read = { state: stateOf, person: (x) => x.owner || '', meeting: (x) => x.meeting_id, due: dueGroup }[by];
  const map = new Map((by === 'state' ? STATES : by === 'due' ? DUE : []).map((k) => [k, []]));
  for (const x of rows) map.set(read(x), [...(map.get(read(x)) ?? []), x]);
  const all = [...map].filter(([, r]) => r.length).map(([key, r]) => ({ key, rows: r }));
  return by === 'person' ? all.sort((a, b) => !a.key - !b.key || b.rows.length - a.rows.length) : all;
}

// ---------- Columns for a chart: one for each day, week or month between two dates
export function columns(items, from, to, dateOf, valueOf = () => 1) {
  const start = new Date(midnight(from)),
    days = daysBetween(start, to) + 1,
    step = days <= 14 ? 'day' : days <= 120 ? 'week' : 'month';
  const slots = [];
  for (let d = new Date(start); +d <= +to;) {
    const next = new Date(d);
    if (step === 'month') next.setMonth(next.getMonth() + 1, 1);
    else next.setDate(next.getDate() + (step === 'day' ? 1 : 7));
    slots.push({ from: new Date(d), to: new Date(Math.min(+next - 1, +to)), value: 0 });
    d = next;
  }
  for (const x of items) {
    const at = +new Date(dateOf(x)),
      slot = slots.findLast((s) => at >= +s.from);
    if (slot && at <= +to) slot.value += valueOf(x);
  }
  return { step, slots };
}

// ---------- Sentences for "what needs you". Each is { key, vars, icon, tone, to }, the most important first.
export function insights({ tasks, meetings = [] }) {
  const open = tasks.filter(isOpen),
    h = health(open),
    out = [];
  const nobody = open.filter((x) => !x.owner).length;
  if (h.late) {
    const oldest = Math.max(...open.filter((x) => stateOf(x) === 'late').map((x) => daysBetween(asDate(x.due), Date.now())));
    out.push({ key: 'iLate', count: ['late', h.late], days: oldest, icon: 'warn', tone: 'danger', to: '/tasks?show=late', go: 'iSee' });
  }
  if (nobody)
    out.push({ key: 'iNobody', n: nobody, total: open.length, icon: 'team', tone: 'warning', to: '/tasks?show=nobody', go: 'iAssign' });
  const send = open.filter((x) => stateOf(x) === 'ready' && !x.assigned).length;
  if (send) out.push({ key: 'iSend', count: ['readyTask', send], icon: 'send', tone: 'success', to: '/tasks?show=ready', go: 'iReview' });
  const foggy = meetings.filter((m) => m.unclear > 0).sort((a, b) => b.unclear - a.unclear)[0];
  if (foggy)
    out.push({
      key: 'iUnclear',
      count: ['unclear', foggy.unclear],
      name: foggy.title,
      icon: 'ask',
      tone: 'warning',
      to: `/meetings/${foggy.id}?tab=analysis`,
      go: 'iOpen',
    });
  const top = byPerson(open)[0];
  if (top && top.tasks.length >= 3 && top.tasks.length / open.length >= 0.4)
    out.push({
      key: 'iBusy',
      name: top.name,
      n: top.tasks.length,
      total: open.length,
      icon: 'week',
      tone: 'neutral',
      to: '/tasks?group=person',
      go: 'iSee',
    });
  const loose = meetings.filter((m) => !m.project_id).length;
  if (loose) out.push({ key: 'iLoose', count: ['looseMeeting', loose], icon: 'projects', tone: 'neutral', to: '/projects', go: 'iSort' });
  const last = meetings.map((m) => +new Date(m.created_at)).sort((a, b) => b - a)[0];
  if (last && daysBetween(last, Date.now()) > 7)
    out.push({
      key: 'iQuiet',
      days: daysBetween(last, Date.now()),
      icon: 'meetings',
      tone: 'neutral',
      to: '/meetings/new',
      go: 'newMeeting',
    });
  return out;
}
