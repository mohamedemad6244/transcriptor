import { useState } from 'react';
import { api } from '../api/index.js';
import { orElse, useLoad } from '../app/hooks.js';
import { usePrefs } from '../app/prefs.jsx';
import { useAction } from '../app/toast.jsx';
import { Button, Confirm, Dialog, Input, Select, TextArea } from '../ui/index.jsx';

export function EditMeeting({ meeting, onClose, onSaved }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const projects = useLoad(() => orElse(api.projects(), []));
  const [f, setF] = useState({
    title: meeting.title,
    context: meeting.context,
    project: meeting.project_id ?? '',
    tags: (meeting.tags ?? []).join(', '),
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Dialog
      title={t('editDetails')}
      onClose={onClose}
      onSubmit={async () => {
        if (!f.title.trim()) return;
        let saved;
        const ok = await run(async () => {
          saved = await api.updateMeeting(meeting.id, {
            title: f.title.trim(),
            // The list does not carry the topic, so it is only sent from the meeting page.
            ...(meeting.context !== undefined && { context: f.context }),
            tags: f.tags
              .split(/[,،]/)
              .map((x) => x.trim())
              .filter(Boolean),
            ...(f.project ? { project_id: +f.project } : { clear_project: true }),
          });
        }, t('saved'));
        if (ok) onSaved(saved);
      }}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" kind="main" busy={!!busy} disabled={!f.title.trim()}>
            {t('save')}
          </Button>
        </>
      }
    >
      <Input label={t('title')} value={f.title} onChange={set('title')} dir="auto" autoFocus />
      <Select
        label={t('project')}
        optional
        value={f.project}
        onChange={set('project')}
        options={[['', t('noProject')], ...(projects.data ?? []).map((p) => [p.id, p.name])]}
      />
      <Input label={t('tags')} optional help={t('tagsHelp')} value={f.tags} onChange={set('tags')} dir="auto" />
      {meeting.context !== undefined && (
        <TextArea label={t('topic')} optional rows={3} value={f.context} onChange={set('context')} dir="auto" />
      )}
    </Dialog>
  );
}

export function DeleteMeeting({ meeting, onClose, onDeleted }) {
  const { t } = usePrefs();
  const [run] = useAction();
  return (
    <Confirm
      danger
      title={t('deleteMeetingAsk')}
      text={t('deleteMeetingText', { name: meeting.title })}
      action={t('deleteMeeting')}
      onClose={onClose}
      onYes={async () => (await run(() => api.deleteMeeting(meeting.id), t('meetingDeleted'))) && onDeleted()}
    />
  );
}
