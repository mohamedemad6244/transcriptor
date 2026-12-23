import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/index.js';
import { orElse, useLoad } from '../app/hooks.js';
import { usePrefs } from '../app/prefs.jsx';
import { useSession } from '../app/session.jsx';
import { useAction } from '../app/toast.jsx';
import { Button, Input, Load, Page, Segmented, Select, StateCard } from '../ui/index.jsx';
import TaskDialog from './TaskDialog.jsx';
import { Fill, isLate, isToday, sendLink, SentState } from './TaskParts.jsx';
import { isMine } from './Today.jsx';

export default function Tasks() {
  const { t, count } = usePrefs();
  const { user, access } = useSession();
  const [params, setParams] = useSearchParams();
  const show = params.get('show') ?? 'open';
  const project = params.get('project') ?? '';
  const [words, setWords] = useState('');
  const [chosen, setChosen] = useState([]);
  const [open, setOpen] = useState(null);
  const [run, busy] = useAction();
  const load = useLoad(api.tasks);
  const projects = useLoad(() => orElse(api.projects(), []));
  const set = (k, v) =>
    setParams(
      (p) => {
        if (v) p.set(k, v);
        else p.delete(k);
        return p;
      },
      { replace: true },
    );
  const odoo = access.workspace.odoo_enabled;

  const tests = {
    open: (x) => !x.odoo_closed,
    mine: (x) => !x.odoo_closed && isMine(x, user),
    late: (x) => !x.odoo_closed && isLate(x.due),
    today: (x) => !x.odoo_closed && isToday(x.due),
    nobody: (x) => !x.odoo_closed && !x.owner,
    nodate: (x) => !x.odoo_closed && !x.due,
    done: (x) => !!x.odoo_closed,
  };
  const names = { open: 'fOpen', mine: 'fMine', late: 'fLate', today: 'fToday', nobody: 'fNobody', nodate: 'fNoDate', done: 'fDone' };
  const inProject = (load.data ?? []).filter(
    (x) =>
      (!project || String(x.project_id) === project) &&
      (!words || `${x.task} ${x.owner ?? ''} ${x.meeting_title}`.toLowerCase().includes(words.toLowerCase())),
  );
  const rows = inProject.filter(tests[show] ?? tests.open);
  const key = (x) => `${x.meeting_id}~${x.task_id}`;
  const ready = inProject.filter((x) => chosen.includes(key(x)) && !x.assigned);

  return (
    <Page
      title={t('navTasks')}
      intro={t('tasksIntro')}
      actions={
        odoo && (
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
      <div className="flex flex-col gap-4">
        <Segmented
          label={t('show')}
          value={show}
          onChange={(x) => set('show', x === 'open' ? '' : x)}
          items={Object.entries(names).map(([k, name]) => [k, `${t(name)} ${load.data ? inProject.filter(tests[k]).length : ''}`])}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input type="search" label={t('searchTasks')} value={words} onChange={(e) => setWords(e.target.value)} dir="auto" />
          <Select
            label={t('project')}
            value={project}
            onChange={(e) => set('project', e.target.value)}
            options={[['', t('allProjects')], ...(projects.data ?? []).map((p) => [String(p.id), p.name])]}
          />
        </div>
      </div>
      <Load load={load}>
        {() =>
          rows.length ? (
            <TaskTable
              rows={rows}
              chosen={odoo ? chosen : null}
              onChoose={(x, on) => setChosen(on ? [...chosen, key(x)] : chosen.filter((k) => k !== key(x)))}
              onEdit={setOpen}
            />
          ) : (
            <StateCard
              icon="tasks"
              title={t(load.data.length ? 'noMatches' : 'noTasksYet')}
              text={t(load.data.length ? 'noMatchesText' : 'noTasksYetText')}
            />
          )
        }
      </Load>
      {ready.length > 0 && (
        <div className="sticky bottom-[calc(88px+env(safe-area-inset-bottom))] z-(--z-sticky) flex flex-wrap items-center gap-3 rounded-lg border border-line bg-selected px-4 py-3 shadow-overlay md:bottom-4">
          <b className="flex-1 basis-40">{count('taskChosen', ready.length)}</b>
          <Button onClick={() => setChosen([])}>{t('clearChoice')}</Button>
          <Button kind="main" icon="send" to={sendLink(ready)}>
            {t('reviewAndSend')}
          </Button>
        </div>
      )}
      {open && (
        <TaskDialog
          meetingId={open.meeting_id}
          sent={open.assigned}
          task={{ id: open.task_id, task: open.task, owner: open.owner, odoo_user_id: open.owner_odoo_user_id, due: open.due }}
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

// Used here and on the project page. `chosen` null means nothing can be selected.
export function TaskTable({ rows, chosen, onChoose, onEdit, hideMeeting }) {
  const { t, due } = usePrefs();
  return (
    <ul className="rounded-lg border border-line bg-card px-4 sm:px-6">
      {rows.map((x) => (
        <li
          key={`${x.meeting_id}~${x.task_id}`}
          className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line py-3 first:border-0"
        >
          {chosen && (
            <input
              type="checkbox"
              aria-label={t('chooseTask', { name: x.task })}
              disabled={x.assigned}
              checked={!x.assigned && chosen.includes(`${x.meeting_id}~${x.task_id}`)}
              onChange={(e) => onChoose(x, e.target.checked)}
              className="size-5 shrink-0 cursor-pointer accent-action disabled:cursor-not-allowed"
            />
          )}
          <div className="min-w-0 flex-1 basis-[220px]">
            <b dir="auto" className="block">
              {x.task}
            </b>
            {!hideMeeting && (
              <Link
                to={`/meetings/${x.meeting_id}?tab=tasks`}
                className="block truncate py-1 text-sm/[22px] text-muted no-underline hover:underline"
              >
                <bdi>{x.meeting_title}</bdi>
              </Link>
            )}
          </div>
          <div className="grid w-full grid-cols-2 gap-2 md:w-[340px]">
            <Fill person label={t('owner')} value={x.owner} missing={t('ownerMissing')} onClick={() => onEdit(x)} />
            <Fill
              label={t('dueDate')}
              value={due(x.due)}
              missing={t('dueMissing')}
              late={isLate(x.due) && !x.odoo_closed}
              onClick={() => onEdit(x)}
            />
          </div>
          <div className="md:w-44">
            <SentState sent={x.assigned ? x : null} />
          </div>
        </li>
      ))}
    </ul>
  );
}
