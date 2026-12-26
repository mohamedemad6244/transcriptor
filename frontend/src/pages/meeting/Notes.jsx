import { useState } from 'react';
import { api } from '../../api/index.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useSession } from '../../app/session.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, Card, TextArea } from '../../ui/index.jsx';

export default function Notes({ meeting: m, setMeeting, rows = 8, help }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const [text, setText] = useState(m.notes ?? '');
  const changed = text !== (m.notes ?? '');
  const may = useSession().mayOn('notes.use', m);
  return (
    <Card className="flex flex-col gap-3">
      <TextArea label={t('myNotes')} rows={rows} help={help} dir="auto" value={text} onChange={(e) => setText(e.target.value)} />
      <Button
        kind="main"
        className="self-start"
        busy={!!busy}
        disabled={!changed || !may}
        onClick={() =>
          run(async () => {
            await api.saveNotes(m.id, text);
            setMeeting((x) => ({ ...x, notes: text }));
          }, t('saved'))
        }
      >
        {t('save')}
      </Button>
    </Card>
  );
}
