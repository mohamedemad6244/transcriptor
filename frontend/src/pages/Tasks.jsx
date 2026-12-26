import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api/index.js';
import { orElse, useLoad } from '../app/hooks.js';
import { health, isOpen, stateOf } from '../app/insight.js';
import { usePrefs } from '../app/prefs.jsx';
import { useSession } from '../app/session.jsx';
import { useAction } from '../app/toast.jsx';
import { HealthBar, Ring } from '../ui/charts.jsx';
import { Button, cx, Icon, Input, Load, Page, Segmented, Select, StateCard, useShown } from '../ui/index.jsx';
import TaskDialog from './TaskDialog.jsx';
import TaskList, { ChosenBar, groupOptions } from './TaskList.jsx';
import { isLate, isToday } from './TaskParts.jsx';
import { isMine } from './Today.jsx';

export const editable = (x) => ({
  id: x.task_id,
  task: x.task,
  owner: x.owner,
  odoo_user_id: x.owner_odoo_user_id,
  due: x.due,
  said: x.said,
});

export default function Tasks() {
  const { t, number } = usePrefs();
  const { user, can } = useSession();
  // Everything chosen here is in the address, so a view can be saved or shared.
  const [params, setParams] = useSearchParams();
  const f = Object.fromEntries(['show', 'project', 'meeting', 'group', 'view'].map((k) => [k, params.get(k) ?? '']));
  const show = f.show || 'open';
  const [words, setWords] = useState('');
  const [chosen, setChosen] = useState([]);
  const [open, setOpen] = useState(null);
  const [run, busy] = useAction();
  const load = useLoad(api.tasks);
  const projects = useLoad(() => orElse(api.projects(), []));
  const set = (next) => {
    setChosen([]);
    setParams(
      (p) => {
        for (const [k, v] of Object.entries(next)) v ? p.set(k, v) : p.delete(k);
        return p;
      },
      { replace: true },
    );
  };

  const tests = {
    open: isOpen,
    mine: (x) => isOpen(x) && isMine(x, user),
    late: (x) => isOpen(x) && isLate(x.due),
    today: (x) => isOpen(x) && isToday(x.due),
    nobody: (x) => isOpen(x) && !x.owner,
    nodate: (x) => isOpen(x) && !x.due,
    ready: (x) => stateOf(x) === 'ready',
    done: (x) => !isOpen(x),
  };
  const names = {
    open: 'fOpen',
    mine: 'fMine',
    late: 'fLate',
    today: 'fToday',
    nobody: 'fNobody',
    nodate: 'fNoDate',
    ready: 'sReady',
    done: 'fDone',
  };
  const inProject = (load.data ?? []).filter((x) => !f.project || String(x.project_id) === f.project);
  const inMeeting = inProject.filter(
    (x) =>
      (!f.meeting || x.meeting_id === f.meeting) &&
      (!words || `${x.task} ${x.owner ?? ''} ${x.meeting_title}`.toLowerCase().includes(words.toLowerCase())),
  );
  const rows = inMeeting.filter(tests[show] ?? tests.open);
  const meeting = f.meeting && inProject.find((x) => x.meeting_id === f.meeting);

  return (
    <Page
      icon="tasks"
      title={t('navTasks')}
      intro={t('tasksIntro')}
      actions={
        can('syncOdoo') && (
          <Button
            icon="sync"
            busy={busy === 'sync'}
            onClick={() =>
              run(
                async () => {
                  await api.syncTasks();
                  await load.reload(true);
                },
                t('synced'),
                'sync',
              )
            }
          >
            {t('syncOdoo')}
          </Button>
        )
      }
    >
      <Load load={load} isEmpty={(x) => !x.length} empty={<StateCard icon="tasks" title={t('noTasksYet')} text={t('noTasksYetText')} />}>
        {() => (
          <div className="grid items-start gap-5 lg:grid-cols-[272px_minmax(0,1fr)]">
            <MeetingRail tasks={inProject} value={f.meeting} onChange={(m) => set({ meeting: m })} />
            <div className="flex min-w-0 flex-col gap-4">
              {meeting && (
                <div className="say glass flex flex-wrap items-center gap-3 rounded-lg border border-line px-4 py-3">
                  <Icon name="meetings" className="text-link" />
                  <b className="min-w-0 flex-1 basis-40 truncate font-display">
                    <bdi>{meeting.meeting_title}</bdi>
                  </b>
                  <Button kind="quiet" to={`/meetings/${f.meeting}`}>
                    {t('openMeeting')}
                  </Button>
                  <Button kind="quiet" icon="close" onClick={() => set({ meeting: '' })}>
                    {t('allMeetings')}
                  </Button>
                </div>
              )}
              <Segmented
                label={t('show')}
                value={show}
                onChange={(x) => set({ show: x === 'open' ? '' : x })}
                items={Object.entries(names).map(([k, name]) => [k, `${t(name)} ${number(inMeeting.filter(tests[k]).length)}`])}
              />
              <div className="flex flex-wrap items-center gap-3">
                <Input
                  type="search"
                  hideLabel
                  label={t('searchTasks')}
                  placeholder={t('searchTasks')}
                  value={words}
                  onChange={(e) => setWords(e.target.value)}
                  dir="auto"
                  className="min-w-48 flex-1 max-sm:basis-full"
                  inputClass="rounded-full! px-4!"
                />
                <Select
                  pill
                  icon="projects"
                  label={t('project')}
                  value={f.project}
                  onChange={(e) => set({ project: e.target.value, meeting: '' })}
                  options={[['', t('allProjects')], ...(projects.data ?? []).map((p) => [String(p.id), p.name, { dot: p.color }])]}
                  className="w-44 max-sm:flex-1"
                />
                <Select
                  pill
                  icon="week"
                  label={t('groupBy')}
                  value={f.group || 'state'}
                  onChange={(e) => set({ group: e.target.value === 'state' ? '' : e.target.value })}
                  options={groupOptions(t, f.meeting ? ['meeting'] : [])}
                  className="w-44 max-sm:flex-1"
                />
                <Segmented
                  label={t('view')}
                  value={f.view || 'list'}
                  onChange={(x) => set({ view: x === 'list' ? '' : x })}
                  items={[
                    ['list', t('viewList')],
                    ['board', t('viewBoard')],
                  ]}
                />
              </div>
              {rows.length ? (
                <TaskList
                  key={`${f.meeting}${f.group}`}
                  rows={rows}
                  by={f.group === 'meeting' && f.meeting ? 'state' : f.group || 'state'}
                  board={f.view === 'board'}
                  hideMeeting={!!f.meeting}
                  chosen={chosen}
                  setChosen={setChosen}
                  onEdit={setOpen}
                />
              ) : (
                <StateCard icon="tasks" title={t('noMatches')} text={t('noMatchesText')} />
              )}
              <ChosenBar rows={rows} chosen={chosen} setChosen={setChosen} onChanged={() => load.reload(true)} />
            </div>
          </div>
        )}
      </Load>
      {open && (
        <TaskDialog
          meetingId={open.meeting_id}
          sent={open.assigned}
          task={editable(open)}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            load.reload(true);
          }}
        />
      )}
    </Page>
  );
}

// Every meeting that has tasks. Choosing one shows only its tasks.
function MeetingRail({ tasks, value, onChange }) {
  const { t, date, number, count } = usePrefs();
  const [words, setWords] = useState('');
  const row = useShown(value);
  const map = new Map();
  for (const x of tasks) map.set(x.meeting_id, [...(map.get(x.meeting_id) ?? []), x]);
  const all = [...map]
    .map(([id, rows]) => ({ id, rows, title: rows[0].meeting_title, at: rows[0].meeting_date }))
    .sort((a, b) => new Date(b.at) - new Date(a.at));
  const shown = all.filter((m) => m.title.toLowerCase().includes(words.toLowerCase()));
  const item = (id, body) => (
    <button
      key={id}
      type="button"
      aria-pressed={value === id}
      onClick={() => onChange(id)}
      className={cx(
        'flex w-60 shrink-0 cursor-pointer items-center gap-3 rounded-md border p-2.5 text-start transition-colors duration-150 lg:w-full',
        value === id ? 'border-action bg-selected' : 'border-transparent hover:bg-selected max-lg:border-line',
      )}
    >
      {body}
    </button>
  );
  const done = tasks.filter((x) => !isOpen(x)).length;
  return (
    <section
      aria-label={t('chooseMeeting')}
      className="glass flex min-w-0 flex-col gap-2 rounded-lg border border-line p-2.5 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-48px)]"
    >
      <h2 className="px-1.5 pt-1 font-display text-[15px] font-semibold">{t('chooseMeeting')}</h2>
      {all.length > 6 && (
        <Input
          type="search"
          hideLabel
          label={t('searchTitles')}
          placeholder={t('searchTitles')}
          value={words}
          onChange={(e) => setWords(e.target.value)}
          dir="auto"
        />
      )}
      <div ref={row} className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-y-auto">
        {item(
          '',
          <>
            <Ring size={42} width={5} value={(done / tasks.length) * 100} label={t('doneOf', { done, total: tasks.length })}>
              {number(tasks.length)}
            </Ring>
            <span className="min-w-0">
              <b className="block">{t('allMeetings')}</b>
              <span className="block text-sm/5 text-muted">{count('meeting', all.length)}</span>
            </span>
          </>,
        )}
        {shown.map((m) => {
          const open = m.rows.filter(isOpen).length;
          return item(
            m.id,
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <b className="block truncate">
                <bdi>{m.title}</bdi>
              </b>
              <HealthBar health={health(m.rows)} />
              <span className="flex justify-between gap-2 text-sm/5 text-muted">
                <span>{count('openTask', open)}</span>
                <span>{date(m.at)}</span>
              </span>
            </span>,
          );
        })}
      </div>
    </section>
  );
}
