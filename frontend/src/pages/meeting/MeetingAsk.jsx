import { useState } from 'react';
import { api } from '../../api/index.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, Input } from '../../ui/index.jsx';
import { Source } from './parts.jsx';

export default function MeetingAsk({ meeting: m, setMeeting, play }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const [q, setQ] = useState('');
  const [asked, setAsked] = useState('');
  const ask = async (e) => {
    e.preventDefault();
    const question = q.trim();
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
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-1 flex-col gap-4" aria-live="polite">
        {!chat.length && !asked && <p className="text-muted">{t('askMeetingText')}</p>}
        {chat.map((c, i) =>
          c.role === 'user' ? (
            <p key={i} dir="auto" className="max-w-[85%] self-start rounded-lg bg-selected px-4 py-3 font-semibold">
              {c.text}
            </p>
          ) : (
            <div key={i} className="flex flex-col gap-3">
              <p dir="auto" className="text-[17px]/[30px] whitespace-pre-line">
                {c.text}
              </p>
              {c.sources?.length > 0 && <h3 className="text-sm font-semibold text-muted">{t('sources')}</h3>}
              {c.sources?.map((s, k) => (
                <Source key={k} source={s} onPlay={play} />
              ))}
            </div>
          ),
        )}
        {asked && (
          <>
            <p dir="auto" className="max-w-[85%] self-start rounded-lg bg-selected px-4 py-3 font-semibold">
              {asked}
            </p>
            <p role="status" className="text-muted">
              {t('looking')}
            </p>
          </>
        )}
      </div>
      <form onSubmit={ask} className="flex gap-2">
        <Input
          size="lg"
          hideLabel
          label={t('question')}
          placeholder={t('askMeeting')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          dir="auto"
          className="flex-1"
        />
        <Button type="submit" kind="main" size="lg" busy={busy === 'on'} disabled={!q.trim()}>
          {t('askGo')}
        </Button>
      </form>
      {chat.length > 0 && (
        <Button
          kind="quiet"
          className="self-start"
          busy={busy === 'clear'}
          onClick={() => run(async () => setMeeting(await api.clearChat(m.id)), t('chatCleared'), 'clear')}
        >
          {t('clearChat')}
        </Button>
      )}
    </div>
  );
}
