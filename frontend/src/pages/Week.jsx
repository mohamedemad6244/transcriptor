import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/index.js';
import { orElse, useLoad } from '../app/hooks.js';
import { byPerson, columns, health, insights, isOpen, stateOf } from '../app/insight.js';
import { isoDate, usePrefs } from '../app/prefs.jsx';
import { Columns, Donut, HealthBar, PeopleBars, Ring, useStateParts } from '../ui/charts.jsx';
import { Avatar, Button, Card, Dot, H2, Icon, IconButton, Input, Load, Page, Panel, Segmented, StateCard } from '../ui/index.jsx';
import Insights from './Insights.jsx';
import { minutes } from './MeetingCard.jsx';
import Stat, { Stats } from './Stat.jsx';
import { useColumns } from './Today.jsx';

const DAY = 864e5;
const RANGES = [
  ['7', 'last7'],
  ['30', 'last30'],
  ['90', 'last90'],
  ['own', 'ownDates'],
];
const VIEWS = [
  ['overview', 'vOverview'],
  ['people', 'people'],
  ['projects', 'navProjects'],
  ['decisions', 'decisions'],
];
const startOf = (iso) => new Date(`${iso}T00:00`);
const endOf = (iso) => new Date(`${iso}T23:59:59`);

// What happened between two dates, and how it compares with the same length of time before it.
export default function Week() {
  const { t, date, number } = usePrefs();
  const [params, setParams] = useSearchParams();
  const range = params.get('range') ?? '';
  const view = params.get('view') ?? 'overview';
  const set = (next) =>
    setParams(
      (p) => {
        for (const [k, v] of Object.entries(next)) v ? p.set(k, v) : p.delete(k);
        return p;
      },
      { replace: true },
    );
  const load = useLoad(async () => {
    const [meetings, tasks, projects, digest] = await Promise.all([
      api.meetings({ limit: 200 }),
      api.tasks(),
      orElse(api.projects(), []),
      orElse(api.digest(), null),
    ]);
    return { meetings: meetings.data, tasks, projects, digest };
  });
  // Without a choice, show the shortest period that has a meeting in it.
  const newest = Math.max(0, ...(load.data?.meetings ?? []).map((m) => +new Date(m.created_at)));
  const auto = ['7', '30', '90'].find((n) => newest > Date.now() - n * DAY) ?? '7';
  const kind = range || auto;
  const today = isoDate(new Date());
  // "back" moves the period into the past, one length at a time.
  const back = +(params.get('back') ?? 0);
  const from = kind === 'own' ? params.get('from') || isoDate(Date.now() - 29 * DAY) : isoDate(Date.now() - ((back + 1) * kind - 1) * DAY);
  const to = kind === 'own' ? params.get('to') || today : isoDate(Date.now() - back * kind * DAY);

  return (
    <Page
      icon="week"
      title={t('navWeek')}
      intro={load.data && t('weekRange', { from: date(startOf(from)), to: date(startOf(to)) })}
      actions={
        <Button className="print:hidden" icon="copy" onClick={() => print()}>
          {t('print')}
        </Button>
      }
    >
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Segmented
          label={t('period')}
          value={kind}
          onChange={(x) => set({ range: x, back: '', from: '', to: '' })}
          items={RANGES.map(([k, name]) => [k, t(name)])}
        />
        {kind === 'own' ? (
          <div className="flex items-center gap-2">
            <Input
              type="date"
              hideLabel
              label={t('fromDate')}
              value={from}
              max={to}
              onChange={(e) => e.target.value && set({ range: 'own', from: e.target.value })}
            />
            <Input
              type="date"
              hideLabel
              label={t('toDate')}
              value={to}
              min={from}
              max={today}
              onChange={(e) => e.target.value && set({ range: 'own', to: e.target.value })}
            />
          </div>
        ) : (
          <div className="flex items-center">
            <IconButton
              icon="back"
              className="ltr:rotate-180"
              label={t('earlier')}
              onClick={() => set({ range: kind, back: String(back + 1) })}
            />
            <IconButton
              icon="back"
              className="rtl:rotate-180 disabled:opacity-40"
              label={t('later')}
              disabled={!back}
              onClick={() => set({ range: kind, back: back > 1 ? String(back - 1) : '' })}
            />
          </div>
        )}
        <span className="flex-1" />
        <Segmented
          label={t('show')}
          value={view}
          onChange={(x) => set({ view: x === 'overview' ? '' : x })}
          items={VIEWS.map(([k, name]) => [k, t(name)])}
        />
      </div>
      {load.data && !range && auto !== '7' && (
        <p className="-mt-2 text-sm text-muted">{t('autoRange', { period: t(RANGES.find(([k]) => k === auto)[1]) })}</p>
      )}
      <Load load={load}>
        {(d) => {
          const a = startOf(from),
            z = endOf(to),
            length = +z - +a,
            within = (at, x, y) => +new Date(at) >= +x && +new Date(at) <= +y;
          const now = d.meetings.filter((m) => within(m.created_at, a, z)).sort((x, y) => new Date(y.created_at) - new Date(x.created_at));
          const before = d.meetings.filter((m) => within(m.created_at, +a - length, +a - 1));
          const tasks = d.tasks.filter((x) => x.meeting_date && within(x.meeting_date, a, z));
          const tasksBefore = d.tasks.filter((x) => x.meeting_date && within(x.meeting_date, +a - length, +a - 1));
          if (!now.length)
            return (
              <StateCard
                icon="week"
                title={t('quietWeek')}
                text={t('quietText')}
                actions={
                  <>
                    <Button kind="main" onClick={() => set({ range: '90', back: '' })}>
                      {t('last90')}
                    </Button>
                    <Button to="/meetings/new">{t('newMeeting')}</Button>
                  </>
                }
              />
            );
          const shared = { d, now, before, tasks, tasksBefore, a, z };
          return view === 'people' ? (
            <People {...shared} />
          ) : view === 'projects' ? (
            <Projects {...shared} />
          ) : view === 'decisions' ? (
            <Decisions key={`${from}${to}`} {...shared} />
          ) : (
            <Overview {...shared} digest={kind === '7' && !back ? d.digest?.summary : ''} number={number} />
          );
        }}
      </Load>
    </Page>
  );
}

const total = (rows, key) => rows.reduce((n, m) => n + (m[key] || 0), 0);

function Overview({ now, before, tasks, tasksBefore, a, z, digest }) {
  const { t, number, count } = usePrefs();
  const named = useColumns();
  const parts = useStateParts();
  const [what, setWhat] = useState('meetings');
  const done = tasks.filter((x) => !isOpen(x)).length;
  const cols = {
    meetings: columns(now, a, z, (m) => m.created_at),
    time: columns(
      now,
      a,
      z,
      (m) => m.created_at,
      (m) => minutes(m.duration),
    ),
    tasks: columns(tasks, a, z, (x) => x.meeting_date),
  };
  return (
    <>
      <Stats>
        <Stat icon="meetings" label={t('navMeetings')} value={now.length} change={now.length - before.length} />
        <Stat
          icon="today"
          label={t('timeInMeetings')}
          value={count('minute', minutes(total(now, 'duration')))}
          change={minutes(total(now, 'duration')) - minutes(total(before, 'duration'))}
        />
        <Stat icon="tasks" label={t('newTasks')} value={tasks.length} change={tasks.length - tasksBefore.length} />
        <Stat
          icon="check"
          label={t('decisions')}
          value={total(now, 'decisions')}
          change={total(now, 'decisions') - total(before, 'decisions')}
        />
      </Stats>
      {digest && (
        <Panel icon="edit" title={t('inShort')}>
          <p dir="auto" className="text-[17px]/[30px] whitespace-pre-line text-pretty">
            {digest}
          </p>
        </Panel>
      )}
      <div className="grid items-stretch gap-4 lg:grid-cols-[7fr_5fr]">
        <Panel
          icon="week"
          title={t('overTime')}
          side={
            <Segmented
              label={t('show')}
              value={what}
              onChange={setWhat}
              items={[
                ['meetings', t('navMeetings')],
                ['time', t('minutesWord')],
                ['tasks', t('navTasks')],
              ]}
            />
          }
        >
          <Columns key={what} label={t('overTime')} data={named(cols[what])} show={number} height={190} />
        </Panel>
        <Panel icon="tasks" title={t('taskState')} text={t('taskStateText')}>
          {tasks.length ? <Donut name={t('navTasks')} parts={parts(health(tasks))} /> : <p className="text-muted">{t('noTasksPeriod')}</p>}
        </Panel>
      </div>
      <div className="grid items-stretch gap-4 lg:grid-cols-[7fr_5fr]">
        <Insights items={insights({ tasks, meetings: now }).filter((x) => x.key !== 'iQuiet')} />
        <Panel icon="check" title={t('finished')}>
          <div className="flex items-center gap-5">
            <Ring
              size={96}
              width={10}
              value={tasks.length ? (done / tasks.length) * 100 : 0}
              colour="var(--s-ready)"
              label={t('doneOf', { done, total: tasks.length })}
            >
              <span className="text-xl">{number(tasks.length ? Math.round((done / tasks.length) * 100) : 0)}%</span>
            </Ring>
            <div>
              <b className="block font-display text-lg">{t('doneOf', { done: number(done), total: number(tasks.length) })}</b>
              <span className="text-muted">{t('finishedText')}</span>
            </div>
          </div>
        </Panel>
      </div>
      <MeetingsList meetings={now} />
    </>
  );
}

function MeetingsList({ meetings }) {
  const { t, date, count, number } = usePrefs();
  const longest = Math.max(1, ...meetings.map((m) => m.duration || 0));
  return (
    <Panel icon="meetings" title={t('meetingsInPeriod')} text={t('meetingsInPeriodText')}>
      <ul>
        {meetings.slice(0, 20).map((m) => (
          <li key={m.id} className="border-t border-line first:border-0">
            <Link
              to={`/meetings/${m.id}`}
              className="-mx-2 flex min-h-13 flex-wrap items-center gap-x-4 gap-y-1 rounded-md px-2 py-2 text-ink no-underline hover:bg-selected"
            >
              <span className="min-w-0 flex-1 basis-52">
                <b className="block truncate">
                  <bdi>{m.title}</bdi>
                </b>
                <span className="text-sm/5 text-muted">{date(m.created_at)}</span>
              </span>
              <span className="flex w-52 items-center gap-2 text-sm text-muted">
                <span className="h-2 flex-1 rounded-full bg-line">
                  <span
                    className="block h-full rounded-full"
                    style={{ width: `${((m.duration || 0) / longest) * 100}%`, background: 'var(--s-ready)' }}
                  />
                </span>
                {count('minute', minutes(m.duration))}
              </span>
              <span className="flex w-28 gap-4 text-sm text-muted">
                <span className="flex items-center gap-1" title={t('navTasks')}>
                  <Icon name="tasks" size={16} />
                  {number(m.action_items)}
                </span>
                <span className="flex items-center gap-1" title={t('decisions')}>
                  <Icon name="check" size={16} />
                  {number(m.decisions)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function People({ tasks }) {
  const { t, number, count } = usePrefs();
  const all = byPerson(tasks);
  const nobody = tasks.filter((x) => isOpen(x) && !x.owner).length;
  if (!all.length)
    return (
      <StateCard
        icon="team"
        title={t('nobodyYet')}
        text={t('nobodyYetText')}
        actions={<Button to="/tasks?show=nobody">{t('iAssign')}</Button>}
      />
    );
  return (
    <>
      <Panel icon="team" title={t('whoCarries')} text={nobody ? count('noOwner', nobody) : ''}>
        <PeopleBars rows={all.map((p) => ({ name: p.name, health: health(p.tasks), total: p.tasks.length }))} />
      </Panel>
      <div className="grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(250px,1fr))]">
        {all.map((p) => {
          const h = health(p.tasks);
          return (
            <Card key={p.name} className="flex flex-col gap-3 sm:p-5">
              <div className="flex items-center gap-3">
                <Avatar name={p.name} size={40} />
                <H2 className="min-w-0 flex-1 truncate">
                  <bdi>{p.name}</bdi>
                </H2>
                <Ring
                  size={46}
                  width={5}
                  value={(h.done / p.tasks.length) * 100}
                  label={t('doneOf', { done: h.done, total: p.tasks.length })}
                >
                  {number(Math.round((h.done / p.tasks.length) * 100))}
                </Ring>
              </div>
              <HealthBar health={h} />
              <ul className="flex flex-col gap-1 text-sm">
                {p.tasks
                  .filter(isOpen)
                  .slice(0, 3)
                  .map((x) => (
                    <li key={x.task_id} className="flex items-center gap-2">
                      <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: `var(--s-${stateOf(x)})` }} />
                      <bdi className="truncate">{x.task}</bdi>
                    </li>
                  ))}
              </ul>
            </Card>
          );
        })}
      </div>
    </>
  );
}

function Projects({ d, now, tasks }) {
  const { t, number, count } = usePrefs();
  const rows = [...d.projects, { id: null, name: t('noProject'), color: '' }]
    .map((p) => ({
      ...p,
      meetings: now.filter((m) => (m.project_id ?? null) === p.id),
      tasks: tasks.filter((x) => (x.project_id ?? null) === p.id),
    }))
    .filter((p) => p.meetings.length || p.tasks.length)
    .sort((x, y) => total(y.meetings, 'duration') - total(x.meetings, 'duration'));
  const all = total(now, 'duration') || 1;
  return (
    <Panel icon="projects" title={t('timeByProject')} text={t('timeByProjectText')}>
      <ul className="flex flex-col gap-4">
        {rows.map((p) => {
          const share = (total(p.meetings, 'duration') / all) * 100;
          return (
            <li key={p.id ?? 'none'} className="flex flex-col gap-2 rounded-md border border-line p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Dot color={p.color} />
                <b className="min-w-0 flex-1 basis-40 truncate font-display">
                  {p.id ? (
                    <Link to={`/projects/${p.id}`} className="text-inherit no-underline hover:underline">
                      <bdi>{p.name}</bdi>
                    </Link>
                  ) : (
                    p.name
                  )}
                </b>
                <span className="text-sm text-muted">
                  {count('meeting', p.meetings.length)}, {count('minute', minutes(total(p.meetings, 'duration')))}
                </span>
                <b className="w-12 text-end tabular-nums">{number(Math.round(share))}%</b>
              </div>
              <span className="h-2.5 rounded-full bg-line">
                <span className="block h-full rounded-full" style={{ width: `${share}%`, background: 'var(--s-ready)' }} />
              </span>
              {p.tasks.length > 0 && (
                <span className="flex items-center gap-3 text-sm text-muted">
                  <span className="shrink-0">{count('openTask', p.tasks.filter(isOpen).length)}</span>
                  <HealthBar health={health(p.tasks)} />
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

// The list of meetings gives only the number of decisions, so the text is read from the meetings themselves.
function Decisions({ now }) {
  const { t, date, number } = usePrefs();
  const [words, setWords] = useState('');
  const some = now.filter((m) => m.decisions > 0).slice(0, 20);
  const load = useLoad(async () => (await Promise.all(some.map((m) => orElse(api.meeting(m.id), null)))).filter(Boolean));
  return (
    <Load load={load} isEmpty={(x) => !x.length} empty={<StateCard icon="check" title={t('noDecisions')} text={t('noDecisionsText')} />}>
      {(all) => {
        const topics = new Map();
        for (const m of all) for (const x of m.summary?.topics ?? []) topics.set(x, (topics.get(x) ?? 0) + 1);
        const match = (x) => x.toLowerCase().includes(words.toLowerCase());
        const rows = all
          .map((m) => ({ ...m, list: (m.summary?.decisions ?? []).filter((x) => match(x) || match(m.title)) }))
          .filter((m) => m.list.length);
        return (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <Input
                type="search"
                hideLabel
                label={t('searchDecisions')}
                placeholder={t('searchDecisions')}
                value={words}
                onChange={(e) => setWords(e.target.value)}
                dir="auto"
                className="min-w-56 flex-1 max-sm:basis-full"
                inputClass="rounded-full! px-4!"
              />
            </div>
            {topics.size > 0 && (
              <Panel icon="language" title={t('topics')}>
                <div className="flex flex-wrap gap-2">
                  {[...topics]
                    .sort((x, y) => y[1] - x[1])
                    .slice(0, 16)
                    .map(([x, n]) => (
                      <Link
                        key={x}
                        to={`/search?q=${encodeURIComponent(x)}`}
                        className="rounded-full bg-selected px-3.5 py-1.5 text-ink no-underline hover:outline-1 hover:outline-action"
                      >
                        <bdi>{x}</bdi>
                        {n > 1 && <b className="ms-1.5 text-link">{number(n)}</b>}
                      </Link>
                    ))}
                </div>
              </Panel>
            )}
            <div className="grid items-start gap-4 lg:grid-cols-2">
              {rows.map((m) => (
                <Panel
                  key={m.id}
                  icon="check"
                  title={
                    <Link to={`/meetings/${m.id}`} className="text-inherit no-underline hover:underline">
                      <bdi>{m.title}</bdi>
                    </Link>
                  }
                  text={date(m.created_at)}
                >
                  <ul className="flex flex-col gap-2">
                    {m.list.map((x, i) => (
                      <li key={i} className="flex gap-2.5">
                        <span aria-hidden="true" className="mt-2.5 size-2 shrink-0 rounded-full" style={{ background: 'var(--s-ready)' }} />
                        <span dir="auto">{x}</span>
                      </li>
                    ))}
                  </ul>
                </Panel>
              ))}
            </div>
            {!rows.length && <p className="text-muted">{t('noMatches')}</p>}
          </>
        );
      }}
    </Load>
  );
}
