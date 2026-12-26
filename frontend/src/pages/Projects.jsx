import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/index.js';
import { orElse, useLoad } from '../app/hooks.js';
import { byPerson, daysBetween, health, isOpen } from '../app/insight.js';
import { usePrefs } from '../app/prefs.jsx';
import { useSession } from '../app/session.jsx';
import { useAction } from '../app/toast.jsx';
import { HealthBar, Ring } from '../ui/charts.jsx';
import { Avatar, Button, Card, H2, Icon, Load, Meta, Page, Panel, Select, StateCard, Tag, Tile } from '../ui/index.jsx';
import ProjectDialog from './ProjectDialog.jsx';
import Stat, { Stats } from './Stat.jsx';

export default function Projects() {
  const { t } = usePrefs();
  const { can } = useSession();
  const [adding, setAdding] = useState(false);
  const load = useLoad(async () => {
    const [projects, tasks, progress, departments, meetings] = await Promise.all([
      api.projects(),
      orElse(api.tasks(), []),
      can('syncOdoo') ? orElse(api.projectProgress(), []) : [], // needs odoo.sync
      orElse(api.departments(), []),
      orElse(
        api.meetings({ limit: 200 }).then((r) => r.data),
        [],
      ),
    ]);
    return {
      tasks,
      loose: meetings.filter((m) => !m.project_id),
      projects: projects.map((p) => ({
        ...p,
        tasks: tasks.filter((x) => x.project_id === p.id),
        list: meetings.filter((m) => m.project_id === p.id),
        odoo: progress.find((x) => x.project_id === p.id),
        teams: departments.filter((d) => p.departments.includes(d.id)),
      })),
    };
  });
  const add = can('projects') && (
    <Button kind="main" icon="plus" onClick={() => setAdding(true)}>
      {t('newProject')}
    </Button>
  );
  const again = () => load.reload(true);
  return (
    <Page icon="projects" title={t('navProjects')} intro={t('projectsIntro')} actions={add}>
      <Load
        load={load}
        isEmpty={(d) => !d.projects.length}
        empty={<StateCard icon="projects" title={t('noProjects')} text={t('noProjectsText')} actions={add} />}
      >
        {(d) => {
          const inside = d.projects.flatMap((p) => p.tasks);
          const h = health(inside);
          return (
            <>
              <Stats>
                <Stat icon="projects" label={t('navProjects')} value={d.projects.length} />
                <Stat icon="tasks" label={t('fOpen')} value={inside.filter(isOpen).length} />
                <Stat icon="warn" label={t('lateTasks')} value={h.late} tone={h.late ? 'danger' : ''} />
                <Stat icon="meetings" label={t('withoutProject')} value={d.loose.length} tone={d.loose.length ? 'warning' : ''} />
              </Stats>
              <div className="grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(320px,1fr))]">
                {d.projects.map((p) => (
                  <ProjectCard key={p.id} project={p} />
                ))}
                {can('projects') && (
                  <button
                    type="button"
                    onClick={() => setAdding(true)}
                    className="glow flex min-h-52 cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-line-strong/60 p-5 text-center hover:border-action"
                  >
                    <Tile icon="plus" big />
                    <b className="font-display">{t('addProject')}</b>
                    <span className="max-w-64 text-sm text-muted">{t('addProjectText')}</span>
                  </button>
                )}
              </div>
              {d.loose.length > 0 && <Loose meetings={d.loose} projects={d.projects} onChanged={again} />}
            </>
          );
        }}
      </Load>
      {adding && (
        <ProjectDialog
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            again();
          }}
        />
      )}
    </Page>
  );
}

function ProjectCard({ project: p }) {
  const { t, count, number } = usePrefs();
  const h = health(p.tasks);
  const people = byPerson(p.tasks);
  const last = p.list[0] && Math.max(...p.list.map((m) => +new Date(m.created_at)));
  const share = p.tasks.length ? (h.done / p.tasks.length) * 100 : 0;
  return (
    <Card as="article" className="relative flex flex-col overflow-clip p-0! hover:shadow-overlay">
      <div className="tint flex min-h-24 items-end gap-3 px-5 pt-5 pb-4 text-white" style={{ '--tint': p.color || undefined }}>
        <div className="min-w-0 flex-1">
          <H2 className="truncate text-xl/8">
            <Link
              to={`/projects/${p.id}`}
              className="text-white no-underline after:absolute after:inset-0 after:rounded-lg hover:underline"
            >
              <bdi>{p.name}</bdi>
            </Link>
          </H2>
          <Meta className="text-white/85!" parts={[p.client, ...p.teams.map((d) => d.name)]} />
        </div>
        {h.late > 0 && <Tag kind="danger">{count('late', h.late)}</Tag>}
      </div>
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-center gap-4">
          <Ring size={60} value={share} label={t('doneOf', { done: h.done, total: p.tasks.length })}>
            {number(Math.round(share))}%
          </Ring>
          <div className="min-w-0 flex-1">
            <b className="block">
              {p.tasks.length ? t('doneOf', { done: number(h.done), total: number(p.tasks.length) }) : t('noTasksYet')}
            </b>
            <span className="text-sm text-muted">
              {count('meeting', p.list.length || p.meetings || 0)}
              {last && (
                <> · {t(daysBetween(last, Date.now()) ? 'lastDays' : 'lastToday', { days: count('day', daysBetween(last, Date.now())) })}</>
              )}
            </span>
          </div>
        </div>
        {p.tasks.length > 0 && <HealthBar health={h} />}
        {p.odoo?.total > 0 && (
          <span className="text-sm text-muted">{t('doneInOdooOf', { done: number(p.odoo.done ?? 0), total: number(p.odoo.total) })}</span>
        )}
        <div className="mt-auto flex items-center gap-1">
          {people.slice(0, 5).map((x) => (
            <span key={x.name} title={x.name} className="-me-2.5 rounded-full ring-2 ring-card">
              <Avatar name={x.name} size={30} />
            </span>
          ))}
          <span className={people.length ? 'ms-4 text-sm text-muted' : 'text-sm text-muted'}>
            {people.length ? count('person', people.length) : t('nobodyYet')}
          </span>
        </div>
      </div>
    </Card>
  );
}

// Meetings that are not in a project yet. Each one can be put in a project from here.
function Loose({ meetings, projects, onChanged }) {
  const { t, date, count } = usePrefs();
  const [run, busy] = useAction();
  const [all, setAll] = useState(false);
  return (
    <Panel icon="meetings" tone="amber" title={t('looseTitle')} text={t('looseText')}>
      <ul>
        {meetings.slice(0, all ? undefined : 6).map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-3 border-t border-line py-2.5 first:border-0">
            <Icon name="meetings" size={16} className="text-link" />
            <span className="min-w-0 flex-1 basis-52">
              <Link to={`/meetings/${m.id}`} className="block truncate font-semibold text-ink no-underline hover:underline">
                <bdi>{m.title}</bdi>
              </Link>
              <Meta parts={[date(m.created_at), count('openTask', m.open_action_items)]} />
            </span>
            <Select
              pill
              icon="projects"
              label={t('putInProject')}
              value=""
              disabled={!!busy}
              onChange={(e) =>
                run(async () => {
                  await api.updateMeeting(m.id, { project_id: +e.target.value });
                  await onChanged();
                }, t('saved'))
              }
              options={projects.map((p) => [String(p.id), p.name, { dot: p.color }])}
              className="w-52"
            />
          </li>
        ))}
      </ul>
      {!all && meetings.length > 6 && (
        <Button kind="quiet" className="self-start" onClick={() => setAll(true)}>
          {t('showAll')}
        </Button>
      )}
    </Panel>
  );
}
