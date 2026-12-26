import { useState } from 'react';
import { api } from '../../api/index.js';
import { readDue, stateOf } from '../../app/insight.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useSession } from '../../app/session.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, Confirm, Segmented, Select } from '../../ui/index.jsx';
import TaskDialog from '../TaskDialog.jsx';
import TaskList, { ChosenBar, groupOptions } from '../TaskList.jsx';
import { sendLink } from '../TaskParts.jsx';
import { editable } from '../Tasks.jsx';

// The tasks of one meeting, in the same shape as the list of all tasks.
export const tasksOf = (m) =>
  (m.summary?.action_items ?? []).map((x) => {
    const sent = m.assignments?.find((a) => (a.task_id ? a.task_id === x.id : a.task === x.task));
    return {
      ...readDue(x.due, m.created_at),
      meeting_id: m.id,
      meeting_title: m.title,
      task_id: x.id,
      task: x.task,
      owner: x.owner,
      owner_odoo_user_id: x.odoo_user_id,
      time: x.time,
      assigned: !!sent,
      odoo_task_url: sent?.odoo_task_url,
      odoo_stage: sent?.odoo_stage,
      odoo_closed: sent?.odoo_closed,
    };
  });

export default function MeetingTasks({ meeting: m, setMeeting, play }) {
  const { t, number } = usePrefs();
  const { can, mayOn } = useSession();
  const edit = mayOn('tasks.edit', m);
  const pick = edit || can('sendToOdoo');
  const [run] = useAction();
  const [open, setOpen] = useState(null);
  const [chosen, setChosen] = useState([]);
  const [show, setShow] = useState('all');
  const [by, setBy] = useState('state');
  const tasks = tasksOf(m);
  const waiting = tasks.filter((x) => !x.assigned);
  const tests = {
    all: () => true,
    fix: (x) => !x.odoo_closed && (!x.owner || !x.due),
    ready: (x) => !x.assigned && stateOf(x) === 'ready',
    odoo: (x) => x.assigned,
  };
  const rows = tasks.filter(tests[show]);
  const done = (x) => {
    setMeeting(x);
    setOpen(null);
  };

  return (
    <div className="flex flex-1 flex-col gap-4">
      {tasks.length ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Segmented
              label={t('show')}
              value={show}
              onChange={(x) => {
                setShow(x);
                setChosen([]);
              }}
              items={[
                ['all', 'all'],
                ['fix', 'mFix'],
                ['ready', 'mReady'],
                ['odoo', 'inOdoo'],
              ].map(([k, key]) => [k, `${t(key)} ${number(tasks.filter(tests[k]).length)}`])}
            />
            <Select
              pill
              icon="week"
              label={t('groupBy')}
              value={by}
              onChange={(e) => setBy(e.target.value)}
              options={groupOptions(t, ['meeting'])}
              className="w-44 max-sm:flex-1"
            />
            <span className="flex-1" />
            {can('sendToOdoo') && waiting.length > 0 && !chosen.length && (
              <Button kind="main" icon="send" to={sendLink(waiting)}>
                {t('sendAll', { n: number(waiting.length) })}
              </Button>
            )}
          </div>
          {rows.length ? (
            <TaskList
              key={by}
              rows={rows}
              by={by}
              hideMeeting
              play={play}
              chosen={pick ? chosen : null}
              setChosen={setChosen}
              onEdit={edit ? (task) => setOpen({ edit: task }) : undefined}
              menu={(x) =>
                edit && [
                  { label: t('editTask'), icon: 'edit', onClick: () => setOpen({ edit: x }) },
                  x.assigned && { label: t('forgetSent'), icon: 'sync', onClick: () => setOpen({ forget: x }) },
                  { label: t('deleteTask'), icon: 'bin', danger: true, onClick: () => setOpen({ remove: x }) },
                ]
              }
            />
          ) : (
            <p className="py-4 text-muted">{t('nothingHere')}</p>
          )}
        </>
      ) : (
        <p className="py-4 text-muted">{t('noTasks')}</p>
      )}
      {edit && (
        <Button kind="quiet" icon="plus" className="self-start" onClick={() => setOpen({ add: true })}>
          {t('addTask')}
        </Button>
      )}
      <ChosenBar
        edit={edit}
        rows={tasks}
        chosen={chosen}
        setChosen={setChosen}
        onChanged={async () => setMeeting(await api.meeting(m.id))}
      />
      {(open?.edit || open?.add) && (
        <TaskDialog
          meetingId={m.id}
          task={open.edit && editable(open.edit)}
          sent={open.edit?.assigned}
          onClose={() => setOpen(null)}
          onSaved={done}
        />
      )}
      {open?.remove && (
        <Confirm
          danger
          title={t('deleteTaskAsk')}
          text={t(open.remove.assigned ? 'deleteSentTaskText' : 'deleteTaskText', { name: open.remove.task })}
          action={t('deleteTask')}
          onClose={() => setOpen(null)}
          onYes={() => run(async () => done(await api.deleteTask(m.id, open.remove.task_id)), t('taskDeleted'))}
        />
      )}
      {open?.forget && (
        <Confirm
          title={t('forgetSent')}
          text={t('forgetSentText')}
          action={t('forgetSent')}
          onClose={() => setOpen(null)}
          onYes={() => run(async () => done(await api.forgetSent(m.id, open.forget.task_id)), t('saved'))}
        />
      )}
    </div>
  );
}
