import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/index.js';
import { orElse, useLoad } from '../app/hooks.js';
import { useSession } from '../app/session.jsx';
import { usePrefs } from '../app/prefs.jsx';
import { Bar, Button, Card, Dot, H2, Load, Meta, Page, StateCard, Tag } from '../ui/index.jsx';
import ProjectDialog from './ProjectDialog.jsx';
import { isLate } from './TaskParts.jsx';

export default function Projects() {
  const { t, count } = usePrefs();
  const { can } = useSession();
  const [adding, setAdding] = useState(false);
  const load = useLoad(async () => {
    const [projects, tasks, progress, departments] = await Promise.all([
      api.projects(),
      orElse(api.tasks(), []),
      can('syncOdoo') ? orElse(api.projectProgress(), []) : [], // needs odoo.sync
      orElse(api.departments(), []),
    ]);
    return projects.map((p) => {
      const mine = tasks.filter((x) => x.project_id === p.id);
      return {
        ...p,
        tasks: mine,
        late: mine.filter((x) => !x.odoo_closed && isLate(x.due)).length,
        odoo: progress.find((x) => x.project_id === p.id),
        teams: departments.filter((d) => p.departments.includes(d.id)),
      };
    });
  });
  const add = can('projects') && (
    <Button kind="main" icon="plus" onClick={() => setAdding(true)}>
      {t('newProject')}
    </Button>
  );
  return (
    <Page title={t('navProjects')} intro={t('projectsIntro')} actions={add}>
      <Load
        load={load}
        isEmpty={(x) => !x.length}
        empty={<StateCard icon="projects" title={t('noProjects')} text={t('noProjectsText')} actions={add} />}
      >
        {(all) => (
          <div className="grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(300px,1fr))] lg:gap-6">
            {all.map((p) => (
              <ProjectCard key={p.id} project={p} />
            ))}
          </div>
        )}
      </Load>
      {adding && (
        <ProjectDialog
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            load.reload(true);
          }}
        />
      )}
    </Page>
  );

  function ProjectCard({ project: p }) {
    const done = p.tasks.filter((x) => x.odoo_closed).length;
    return (
      <Card as="article" className="relative flex flex-col gap-3 sm:p-5">
        <div>
          <H2 className="flex items-center gap-2.5">
            <Dot color={p.color} />
            <Link
              to={`/projects/${p.id}`}
              className="text-inherit no-underline after:absolute after:inset-0 after:rounded-lg hover:underline"
            >
              <bdi>{p.name}</bdi>
            </Link>
          </H2>
          <Meta parts={[p.client, ...p.teams.map((d) => d.name)]} />
        </div>
        {p.tasks.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <Bar value={(done / p.tasks.length) * 100} label={t('doneTasks')} />
            <span className="text-sm text-muted">{t('doneOf', { done, total: p.tasks.length })}</span>
          </div>
        ) : (
          <span className="text-sm text-muted">{t('noTasksYet')}</span>
        )}
        {p.odoo?.total > 0 && (
          <span className="text-sm text-muted">{t('doneInOdooOf', { done: p.odoo.done ?? 0, total: p.odoo.total })}</span>
        )}
        <div className="mt-auto flex flex-wrap gap-2">
          {p.meetings !== undefined && <Tag>{count('meeting', p.meetings)}</Tag>}
          {p.late > 0 && <Tag kind="danger">{count('late', p.late)}</Tag>}
        </div>
      </Card>
    );
  }
}
