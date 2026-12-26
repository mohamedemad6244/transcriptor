import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/index.js';
import { orElse, useLoad } from '../app/hooks.js';
import { columns, health, insights, isOpen } from '../app/insight.js';
import { useSession } from '../app/session.jsx';
import { usePrefs } from '../app/prefs.jsx';
import { useAction } from '../app/toast.jsx';
import { Columns, Donut, PeopleBars, useStateParts } from '../ui/charts.jsx';
import { Button, Confirm, Dialog, IconButton, Load, Menu, Meta, Page, Panel, StateCard, Tabs } from '../ui/index.jsx';
import Insights from './Insights.jsx';
import MeetingCard from './MeetingCard.jsx';
import ProjectDialog, { DepartmentChoice } from './ProjectDialog.jsx';
import Stat, { Stats } from './Stat.jsx';
import TaskDialog from './TaskDialog.jsx';
import TaskList, { ChosenBar } from './TaskList.jsx';
import { editable } from './Tasks.jsx';
import { peopleRows, useColumns } from './Today.jsx';

export default function Project() {
  const { id } = useParams();
  const { t, number } = usePrefs();
  const go = useNavigate();
  const { can } = useSession();
  const [run, busy] = useAction();
  const [tab, setTab] = useState('overview');
  const [open, setOpen] = useState(null);
  const [chosen, setChosen] = useState([]);
  const load = useLoad(async () => {
    const [projects, meetings, tasks, progress, departments] = await Promise.all([
      api.projects(),
      api.meetings({ project_id: id, limit: 60 }),
      orElse(api.tasks(), []),
      can('syncOdoo') ? orElse(api.projectProgress(), []) : [], // needs odoo.sync
      orElse(api.departments(), []),
    ]);
    const project = projects.find((p) => String(p.id) === id);
    if (!project) throw Object.assign(new Error(), { status: 404 });
    return {
      project,
      meetings: meetings.data,
      total: meetings.total ?? meetings.count,
      tasks: tasks.filter((x) => String(x.project_id) === id),
      odoo: progress.find((x) => String(x.project_id) === id),
      departments,
    };
  }, [id]);
  const p = load.data?.project;
  const again = () => {
    setOpen(null);
    load.reload(true);
  };
  return (
    <Page
      icon="projects"
      title={p?.name ?? t('project')}
      intro={
        p && (
          <Meta
            parts={[
              p.client,
              ...load.data.departments.filter((d) => p.departments.includes(d.id)).map((d) => d.name),
              p.odoo_project_id && `Odoo: ${p.odoo_project_name || p.odoo_project_id}`,
            ]}
          />
        )
      }
      actions={
        p && (
          <>
            <Button to="/ask">{t('navAsk')}</Button>
            <Button kind="main" icon="plus" to={`/meetings/new?project=${id}`}>
              {t('newMeeting')}
            </Button>
            {can('projects') && (
              <Menu
                items={[
                  { label: t('editProject'), icon: 'edit', onClick: () => setOpen('edit') },
                  { label: t('chooseDepartments'), icon: 'team', onClick: () => setOpen('teams') },
                  { label: t('deleteProject'), icon: 'bin', danger: true, onClick: () => setOpen('delete') },
                ]}
                trigger={(x) => <IconButton icon="dots" label={t('more')} {...x} />}
              />
            )}
          </>
        )
      }
    >
      <Load load={load}>
        {(d) => (
          <>
            <div className="tint -mb-2 h-2 rounded-full" style={{ '--tint': d.project.color || undefined }} />
            <Stats>
              <Stat icon="meetings" label={t('navMeetings')} value={d.total} />
              <Stat icon="tasks" label={t('fOpen')} value={d.tasks.filter(isOpen).length} />
              <Stat icon="warn" label={t('lateTasks')} value={health(d.tasks).late} tone={health(d.tasks).late ? 'danger' : ''} />
              {d.odoo?.total > 0 ? (
                <Stat icon="check" label={t('doneInOdoo')} value={`${number(d.odoo.done ?? 0)} / ${number(d.odoo.total)}`} />
              ) : (
                <Stat icon="check" label={t('doneTasks')} value={d.tasks.filter((x) => !isOpen(x)).length} />
              )}
            </Stats>
            <Tabs
              label={t('project')}
              value={tab}
              onChange={setTab}
              items={[
                ['overview', t('vOverview'), 'week'],
                ['tasks', t('navTasks'), 'tasks'],
                ['meetings', t('navMeetings'), 'meetings'],
              ]}
            />
            {tab === 'overview' && <Overview {...d} />}
            {tab === 'meetings' &&
              (d.meetings.length ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(300px,1fr))] lg:gap-6">
                    {d.meetings.map((m) => (
                      <MeetingCard key={m.id} meeting={m} onChange={() => load.reload(true)} />
                    ))}
                  </div>
                  {d.total > d.meetings.length && (
                    <Button className="self-start" to={`/meetings?project=${id}`}>
                      {t('allMeetings')}
                    </Button>
                  )}
                </>
              ) : (
                <StateCard icon="meetings" title={t('noProjectMeetings')} text={t('noProjectMeetingsText')} />
              ))}
            {tab === 'tasks' &&
              (d.tasks.length ? (
                <>
                  <TaskList rows={d.tasks} chosen={chosen} setChosen={setChosen} onEdit={(task) => setOpen({ task })} />
                  <ChosenBar rows={d.tasks} chosen={chosen} setChosen={setChosen} onChanged={() => load.reload(true)} />
                </>
              ) : (
                <StateCard icon="tasks" title={t('noTasksYet')} text={t('noTasksYetText')} />
              ))}
          </>
        )}
      </Load>
      {open === 'edit' && <ProjectDialog project={p} onClose={() => setOpen(null)} onSaved={again} />}
      {open === 'teams' && (
        <Teams
          project={p}
          all={load.data.departments}
          busy={busy}
          onClose={() => setOpen(null)}
          onSave={(x) =>
            run(async () => {
              await api.setProjectDepartments(p.id, x);
              again();
            }, t('saved'))
          }
        />
      )}
      {open === 'delete' && (
        <Confirm
          danger
          title={t('deleteProjectAsk')}
          text={t('deleteProjectText', { name: p.name })}
          action={t('deleteProject')}
          onClose={() => setOpen(null)}
          onYes={async () => (await run(() => api.deleteProject(p.id), t('projectDeleted'))) && go('/projects')}
        />
      )}
      {open?.task && (
        <TaskDialog
          meetingId={open.task.meeting_id}
          sent={open.task.assigned}
          task={editable(open.task)}
          onClose={() => setOpen(null)}
          onSaved={again}
        />
      )}
    </Page>
  );
}

function Teams({ project, all, busy, onClose, onSave }) {
  const { t } = usePrefs();
  const [value, setValue] = useState(project.departments);
  return (
    <Dialog
      title={t('chooseDepartments')}
      intro={t('chooseDepartmentsText')}
      onClose={onClose}
      onSubmit={() => onSave(value)}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" kind="main" busy={!!busy}>
            {t('save')}
          </Button>
        </>
      }
    >
      {all.length ? (
        <DepartmentChoice all={all} value={value} onChange={setValue} />
      ) : (
        <p className="text-muted">{t('noDepartmentsYet')}</p>
      )}
    </Dialog>
  );
}

function Overview({ tasks, meetings }) {
  const { t, number } = usePrefs();
  const parts = useStateParts();
  const named = useColumns();
  if (!tasks.length && !meetings.length)
    return <StateCard icon="meetings" title={t('noProjectMeetings')} text={t('noProjectMeetingsText')} />;
  const people = peopleRows(tasks).slice(0, 6);
  const first = Math.min(...meetings.map((m) => +new Date(m.created_at)), Date.now() - 55 * 864e5);
  return (
    <div className="grid items-stretch gap-4 lg:grid-cols-2">
      <Insights items={insights({ tasks, meetings })} />
      <Panel icon="tasks" title={t('taskState')}>
        {tasks.length ? <Donut name={t('navTasks')} parts={parts(health(tasks))} /> : <p className="text-muted">{t('noTasksYet')}</p>}
      </Panel>
      <Panel icon="team" title={t('whoCarries')}>
        {people.length ? <PeopleBars rows={people} /> : <p className="text-muted">{t('nobodyYet')}</p>}
      </Panel>
      <Panel icon="week" title={t('meetingsOverTime')}>
        <Columns label={t('meetingsOverTime')} data={named(columns(meetings, first, new Date(), (m) => m.created_at))} show={number} />
      </Panel>
    </div>
  );
}
