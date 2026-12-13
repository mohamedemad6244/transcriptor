import { useEffect, useState } from 'react';
import { Bot, ExternalLink, Square } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useI18n } from '../../i18n';
import { api } from '../../services/api';
import { useAccess } from '../../services/access';
import { parseMeetingLink } from '../../utils/meetingLink';

interface BotSession {
  id: string; platform: string; link: string; title: string; state: string;
  error: string | null; meeting_id: string | null; created_at: string;
}

const ACTIVE = ['queued', 'joining', 'waiting', 'recording', 'processing'];
const STATE_LABEL: Record<string, string> = {
  queued: 'Starting', joining: 'Opening the meeting', waiting: 'Waiting to be admitted',
  recording: 'Recording', processing: 'Saving the recording', done: 'Done', failed: 'Failed', stopped: 'Stopped',
};
const STATE_TONE: Record<string, string> = { recording: 'info', waiting: 'warn', failed: 'danger', done: 'ok' };

function detail(error: any, fallback: string) {
  const d = error?.response?.data?.detail;
  return typeof d === 'string' ? d : fallback;
}

export default function OnlineMeetingPanel() {
  const { t } = useI18n();
  const { can } = useAccess();
  const canBot = can('bot.use');
  const [input, setInput] = useState('');
  const [title, setTitle] = useState('');
  const [sessions, setSessions] = useState<BotSession[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const link = parseMeetingLink(input);
  const invalid = !!input.trim() && !link;
  const isMeet = link?.platform === 'Google Meet';

  async function load() {
    try { setSessions((await api.get('/bots')).data); } catch { /* keep the last list */ }
  }
  const anyActive = sessions.some(s => ACTIVE.includes(s.state));
  useEffect(() => {
    if (!canBot) return;
    load();
    const timer = setInterval(load, anyActive ? 4000 : 20000);
    return () => clearInterval(timer);
  }, [canBot, anyActive]);

  async function send() {
    setBusy(true); setError('');
    try {
      await api.post('/bots', { link: input, title });
      setInput(''); setTitle('');
      await load();
    } catch (e) { setError(detail(e, t('Could not send the bot.'))); }
    finally { setBusy(false); }
  }
  async function stop(id: string) {
    try { await api.post(`/bots/${id}/stop`); await load(); }
    catch (e) { setError(detail(e, t('Could not stop the bot.'))); }
  }

  return (
    <section className="mb-4 space-y-3 rounded-xl border border-neutral-200 p-4 dark:border-neutral-700">
      <label className="block">
        <span className="label">{t('Meeting link')}</span>
        <input type="url" dir="ltr" className="input" autoComplete="off" spellCheck={false}
          placeholder="https://meet.google.com/abc-defg-hij" value={input}
          aria-invalid={invalid} onChange={e => setInput(e.target.value)} />
      </label>
      {canBot && link && <label className="block">
        <span className="label">{t('Title (optional)')}</span>
        <input className="input" maxLength={250} value={title} onChange={e => setTitle(e.target.value)} />
      </label>}
      <div aria-live="polite" className="space-y-2">
        {invalid && <p className="text-sm text-red-600 dark:text-red-400">{t('Paste a direct HTTPS invitation link from Google Meet, Zoom or Teams.')}</p>}
        {link && !isMeet && canBot && <p className="text-sm text-amber-600">{t('The bot joins Google Meet for now. Teams and Zoom are coming next.')}</p>}
        {link && <div className="flex flex-wrap gap-2">
          {canBot && isMeet && <button className="btn-primary" disabled={busy} onClick={send}>
            <Bot className="h-4 w-4" /> {busy ? t('Sending…') : t('Send the bot to record')}
          </button>}
          <a href={link.href} target="_blank" rel="noopener noreferrer" className="btn-secondary">
            <ExternalLink className="h-4 w-4" /> {t('Join in browser')} · {link.platform}
          </a>
        </div>}
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      </div>
      {canBot && <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
        {t('“MeetScribe Notetaker” asks to join. Someone in the meeting must press Admit. It leaves when the meeting ends, and the transcript appears in Meetings.')}
      </p>}

      {canBot && sessions.length > 0 && <ul className="divide-y divide-[var(--workspace-line)] border-t border-[var(--workspace-line)] pt-1">
        {sessions.slice(0, 6).map(s => (
          <li key={s.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{s.title || s.link.replace('https://', '')}</div>
              {s.error && <div className="text-xs text-red-600 dark:text-red-400">{t(s.error)}</div>}
            </div>
            <span className={`dash-chip ${STATE_TONE[s.state] || ''}`}>{t(STATE_LABEL[s.state] || s.state)}</span>
            {ACTIVE.includes(s.state) && s.state !== 'processing' &&
              <button className="btn-ghost" onClick={() => stop(s.id)} aria-label={t('Stop and save')}>
                <Square className="h-4 w-4" /> {t('Stop and save')}
              </button>}
            {s.meeting_id && <Link className="btn-ghost" to={`/meetings/${s.meeting_id}`}>{t('Open')}</Link>}
          </li>
        ))}
      </ul>}
    </section>
  );
}
