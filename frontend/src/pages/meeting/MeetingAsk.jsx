import { useState } from 'react';
import { api } from '../../api/index.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, Card } from '../../ui/index.jsx';
import { Composer, Idea, Messages } from '../Chat.jsx';

export default function MeetingAsk({ meeting: m, setMeeting, play }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const [q, setQ] = useState('');
  const [asked, setAsked] = useState('');
  const ask = async (text) => {
    const question = text.trim();
    if (!question || busy) return;
    setAsked(question);
    setQ('');
    const ok = await run(async () => {
      const r = await api.askMeeting(m.id, question);
      setMeeting((x) => ({ ...x, chat: r.chat }));
    });
    setAsked('');
    if (!ok) setQ(question);
  };
  const chat = m.chat ?? [];
  const ideas = [
    ['check', t('qDecided')],
    ['warn', t('qOpen')],
    ['team', t('qWho')],
    ...(m.summary?.topics ?? []).slice(0, 3).map((x) => ['ask', t('qTopic', { name: x })]),
  ];
  return (
    <Card className="flex flex-1 flex-col gap-5">
      {!chat.length && !asked && (
        <div className="flex flex-col gap-4">
          <p className="text-muted">{t('askMeetingText')}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {ideas.map(([icon, text]) => (
              <Idea key={text} icon={icon} onClick={() => ask(text)}>
                {text}
              </Idea>
            ))}
          </div>
        </div>
      )}
      <Messages messages={chat} waiting={asked} onPlay={play} />
      <div className="mt-auto flex flex-col gap-2">
        <Composer value={q} onChange={setQ} onSend={ask} busy={!!busy} placeholder={t('askMeeting')} />
        {chat.length > 0 && (
          <Button
            kind="quiet"
            icon="bin"
            className="self-start"
            busy={busy === 'clear'}
            onClick={() => run(async () => setMeeting(await api.clearChat(m.id)), t('chatCleared'), 'clear')}
          >
            {t('clearChat')}
          </Button>
        )}
      </div>
    </Card>
  );
}
