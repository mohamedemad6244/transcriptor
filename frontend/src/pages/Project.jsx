import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/index.js';
import { orElse, useLoad } from '../app/hooks.js';
import { useSession } from '../app/session.jsx';
import { usePrefs } from '../app/prefs.jsx';
import { useAction } from '../app/toast.jsx';
import { Button, Confirm, Dialog, IconButton, Load, Menu, Meta, Page, StateCard, Tabs } from '../ui/index.jsx';
import MeetingCard from './MeetingCard.jsx';
import ProjectDialog, { DepartmentChoice } from './ProjectDialog.jsx';
import Stat from './Stat.jsx';
import TaskDialog from './TaskDialog.jsx';
import { isLate } from './TaskParts.jsx';
import { TaskTable } from './Tasks.jsx';

export default function Project() {
  const { id } = useParams();
  const { t, number } = usePrefs();
  const go = useNavigate();
  const { can } = useSession();
  const [run, busy] = useAction();
  const [tab, setTab] = useState('meetings');
  const [open, setOpen] = useState(null);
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
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Stat label={t('navMeetings')} value={d.total} />
              <Stat label={t('fOpen')} value={d.tasks.filter((x) => !x.odoo_closed).length} />
              <Stat
                label={t('lateTasks')}
                value={d.tasks.filter((x) => !x.odoo_closed && isLate(x.due)).length}
                tone={d.tasks.some((x) => !x.odoo_closed && isLate(x.due)) ? 'danger' : ''}
              />
              {d.odoo?.total > 0 ? (
                <Stat label={t('doneInOdoo')} value={`${number(d.odoo.done ?? 0)} / ${number(d.odoo.total)}`} />
              ) : (
                <Stat label={t('doneTasks')} value={d.tasks.filter((x) => x.odoo_closed).length} />
              )}
            </div>
            <Tabs
              label={t('project')}
              value={tab}
              onChange={setTab}
              items={[
                ['meetings', t('navMeetings')],
                ['tasks', t('navTasks')],
              ]}
            />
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
                <TaskTable rows={d.tasks} chosen={null} onEdit={(task) => setOpen({ task })} />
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
          task={{
            id: open.task.task_id,
            task: open.task.task,
            owner: open.task.owner,
            odoo_user_id: open.task.owner_odoo_user_id,
            due: open.task.due,
          }}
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
