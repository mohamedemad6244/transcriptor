import { useState } from 'react';
import { api } from '../../api/index.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useSession } from '../../app/session.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, Confirm, IconButton, Menu } from '../../ui/index.jsx';
import TaskDialog from '../TaskDialog.jsx';
import { Fill, isLate, sendLink, SentState } from '../TaskParts.jsx';
import { Moment } from './parts.jsx';

export default function MeetingTasks({ meeting: m, setMeeting, play }) {
  const { t, due, count } = usePrefs();
  const { can, mayOn } = useSession();
  const edit = mayOn('tasks.edit', m);
  const [run] = useAction();
  const [open, setOpen] = useState(null);
  const tasks = m.summary?.action_items ?? [];
  const sentOf = (x) => m.assignments?.find((a) => (a.task_id ? a.task_id === x.id : a.task === x.task));
  const [off, setOff] = useState([]); // everything not sent starts selected
  const waiting = tasks.filter((x) => !sentOf(x));
  const chosen = waiting.filter((x) => !off.includes(x.id));
  const incomplete = chosen.filter((x) => !x.owner || !x.due).length;
  const done = (x) => {
    setMeeting(x);
    setOpen(null);
  };

  return (
    <div className="flex flex-1 flex-col gap-3">
      {!tasks.length && <p className="py-4 text-muted">{t('noTasks')}</p>}
      <ul className="flex flex-col">
        {tasks.map((x) => {
          const sent = sentOf(x);
          return (
            <li
              key={x.id}
              className="grid grid-cols-[32px_minmax(0,1fr)_44px] items-center gap-x-2 gap-y-2 border-t border-line py-2.5 first:border-0 sm:grid-cols-[32px_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.1fr)_44px]"
            >
              <input
                type="checkbox"
                aria-label={t('chooseTask', { name: x.task })}
                checked={!sent && !off.includes(x.id)}
                disabled={!!sent || !can('sendToOdoo')}
                onChange={(e) => setOff(e.target.checked ? off.filter((i) => i !== x.id) : [...off, x.id])}
                className="size-5 cursor-pointer accent-action disabled:cursor-not-allowed"
              />
              <div className="min-w-0">
                <b dir="auto" className="block">
                  {x.task}
                </b>
                <span className="flex flex-wrap items-center gap-x-3">
                  <Moment time={x.time} onPlay={play} />
                  {x.manual && <span className="text-sm text-muted">{t('addedByHand')}</span>}
                  <SentState sent={sent} />
                </span>
              </div>
              <div className="max-sm:col-span-3 max-sm:row-start-2 max-sm:grid max-sm:grid-cols-2 max-sm:gap-2 sm:contents">
                <Fill
                  person
                  label={t('owner')}
                  value={x.owner}
                  missing={t('ownerMissing')}
                  disabled={!edit}
                  onClick={() => setOpen({ edit: x, sent })}
                />
                <Fill
                  label={t('dueDate')}
                  value={due(x.due)}
                  missing={t('dueMissing')}
                  late={isLate(x.due) && !sent?.odoo_closed}
                  disabled={!edit}
                  onClick={() => setOpen({ edit: x, sent })}
                />
              </div>
              {edit && (
                <Menu
                  items={[
                    { label: t('editTask'), icon: 'edit', onClick: () => setOpen({ edit: x, sent }) },
                    sent && { label: t('forgetSent'), icon: 'sync', onClick: () => setOpen({ forget: x }) },
                    { label: t('deleteTask'), icon: 'bin', danger: true, onClick: () => setOpen({ remove: x, sent }) },
                  ]}
                  trigger={(p) => <IconButton icon="dots" label={t('moreFor', { name: x.task })} {...p} />}
                />
              )}
            </li>
          );
        })}
      </ul>
      {edit && (
        <Button kind="quiet" icon="plus" className="self-start" onClick={() => setOpen({ add: true })}>
          {t('addTask')}
        </Button>
      )}
      {can('sendToOdoo') && waiting.length > 0 && (
        <div className="mt-auto flex flex-wrap items-center gap-3 rounded-md bg-selected px-4 py-3">
          <span className="flex-1 basis-48">
            <b>{count('taskChosen', chosen.length)}</b> {incomplete > 0 && count('incomplete', incomplete)}
          </span>
          <Button
            kind="main"
            icon="send"
            disabled={!chosen.length}
            to={chosen.length ? sendLink(chosen.map((x) => ({ meeting_id: m.id, task_id: x.id }))) : undefined}
          >
            {t('reviewAndSend')}
          </Button>
        </div>
      )}
      {(open?.edit || open?.add) && (
        <TaskDialog meetingId={m.id} task={open.edit} sent={open.sent} onClose={() => setOpen(null)} onSaved={done} />
      )}
      {open?.remove && (
        <Confirm
          danger
          title={t('deleteTaskAsk')}
          text={t(open.sent ? 'deleteSentTaskText' : 'deleteTaskText', { name: open.remove.task })}
          action={t('deleteTask')}
          onClose={() => setOpen(null)}
          onYes={() => run(async () => done(await api.deleteTask(m.id, open.remove.id)), t('taskDeleted'))}
        />
      )}
      {open?.forget && (
        <Confirm
          title={t('forgetSent')}
          text={t('forgetSentText')}
          action={t('forgetSent')}
          onClose={() => setOpen(null)}
          onYes={() => run(async () => done(await api.forgetSent(m.id, open.forget.id)), t('saved'))}
        />
      )}
    </div>
  );
}
