import { useState } from 'react';
import { api } from '../api/index.js';
import { orElse, useLoad } from '../app/hooks.js';
import { useSession } from '../app/session.jsx';
import { usePrefs } from '../app/prefs.jsx';
import { useAction } from '../app/toast.jsx';
import { Button, Dialog, Input, Select } from '../ui/index.jsx';

// Gives the same owner, the same date, or both, to many tasks. What is left empty does not change.
export default function BulkDialog({ tasks, onClose, onSaved }) {
  const { t, count } = usePrefs();
  const [run, busy] = useAction();
  const { can } = useSession();
  const people = useLoad(() => (can('sendToOdoo') ? orElse(api.odooUsers(), []) : []));
  const [f, setF] = useState({ who: '', name: '', due: '' });
  const person = (people.data ?? []).find((p) => String(p.id) === f.who);
  const owner = person?.name ?? (f.who === 'other' ? f.name.trim() : '');
  const save = async () => {
    const body = {
      ...(owner && { owner, ...(person ? { odoo_user_id: person.id } : { clear_odoo_user: true }) }),
      ...(f.due && { due: f.due }),
    };
    let failed = 0;
    // One after the other: tasks of the same meeting are saved in one record on the server.
    await run(async () => {
      for (const x of tasks) await api.updateTask(x.meeting_id, x.task_id, body).catch(() => failed++);
      if (failed) throw new Error(t('someFailed', { n: failed, total: tasks.length }));
    }, t('saved'));
    onSaved();
  };
  return (
    <Dialog
      title={t('setForAll')}
      intro={`${count('taskChosen', tasks.length)} ${t('setForAllText')}`}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" kind="main" busy={!!busy} disabled={!owner && !f.due}>
            {t('save')}
          </Button>
        </>
      }
    >
      <Select
        label={t('owner')}
        value={f.who}
        onChange={(e) => setF({ ...f, who: e.target.value })}
        options={[['', t('leaveAsIs')], ...(people.data ?? []).map((p) => [String(p.id), p.name]), ['other', t('otherPerson')]]}
      />
      {f.who === 'other' && <Input label={t('name')} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} dir="auto" />}
      <Input type="date" label={t('dueDate')} optional value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} />
      {tasks.some((x) => x.assigned) && <p className="text-sm text-muted">{t('bulkInOdoo')}</p>}
    </Dialog>
  );
}
