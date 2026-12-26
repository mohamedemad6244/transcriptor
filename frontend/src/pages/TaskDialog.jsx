import { useRef, useState } from 'react';
import { api } from '../api/index.js';
import { orElse, useLoad } from '../app/hooks.js';
import { asDate, isoDate, usePrefs } from '../app/prefs.jsx';
import { useAction } from '../app/toast.jsx';
import { Button, Dialog, Input, Select, TextArea } from '../ui/index.jsx';
import { useSession } from '../app/session.jsx';

const OTHER = 'other';

// Add or change one task. `task` is empty for a new one.
export default function TaskDialog({ meetingId, task, sent, onClose, onSaved }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const { can } = useSession();
  const people = useLoad(() => (can('sendToOdoo') ? orElse(api.odooUsers(), []) : []));
  const [f, setF] = useState({
    task: task?.task ?? '',
    who: task?.odoo_user_id ? String(task.odoo_user_id) : task?.owner ? OTHER : '',
    name: task?.owner ?? '',
    due: asDate(task?.due) ? isoDate(asDate(task.due)) : '',
  });
  const said = task?.said || (task?.due && !asDate(task.due) ? task.due : '');
  const guess = useRef(task?.said ? f.due : '').current; // worked out from the words, so it is not saved unless changed
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    if (!f.task.trim()) return;
    const person = (people.data ?? []).find((p) => String(p.id) === f.who);
    const owner = person ? person.name : f.who === OTHER ? f.name.trim() : f.who ? task.owner : '';
    const body = { task: f.task.trim(), owner, due: (f.due === guess ? said : '') || f.due || '' };
    if (f.who && f.who !== OTHER) body.odoo_user_id = +f.who;
    let next;
    const ok = await run(
      async () => {
        next = task
          ? await api.updateTask(meetingId, task.id, { ...body, ...(!body.odoo_user_id && { clear_odoo_user: true }) })
          : await api.addTask(meetingId, { ...body, owner: owner || null, due: body.due || null });
      },
      t(task ? 'saved' : 'taskAdded'),
    );
    if (ok) onSaved(next);
  };
  const known = (people.data ?? []).some((p) => String(p.id) === f.who);
  return (
    <Dialog
      title={t(task ? 'editTask' : 'addTask')}
      intro={sent ? t('editSentTask') : ''}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" kind="main" busy={!!busy} disabled={!f.task.trim()}>
            {t('save')}
          </Button>
        </>
      }
    >
      <TextArea label={t('task')} rows={2} value={f.task} onChange={set('task')} dir="auto" autoFocus />
      <Select
        label={t('owner')}
        value={f.who}
        onChange={set('who')}
        options={[
          ['', t('noOwner')],
          ...(f.who && f.who !== OTHER && !known ? [[f.who, task?.owner ?? '']] : []),
          ...(people.data ?? []).map((p) => [String(p.id), p.name]),
          [OTHER, t('otherPerson')],
        ]}
        help={people.data?.length ? t('ownerHelp') : ''}
      />
      {f.who === OTHER && <Input label={t('name')} value={f.name} onChange={set('name')} dir="auto" />}
      <Input
        type="date"
        label={t('dueDate')}
        optional
        value={f.due}
        onChange={set('due')}
        help={said ? t('saidInMeeting', { text: said }) : ''}
      />
    </Dialog>
  );
}
