import React, { useEffect, useRef, useState } from 'react';
import Select from '../../components/ui/Select';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useIsMutating } from '@tanstack/react-query';
import { ArrowUpRight, AudioLines, ChevronRight, FolderKanban, Loader2, MessageCircle, MessagesSquare, Send, Sparkles } from 'lucide-react';
import { useAsk, useMeeting, useMeetings, useProjects } from '../../hooks/useApi';
import { useI18n } from '../../i18n';
import PageArtwork from '../../components/ui/PageArtwork';
import TimeLinks from '../../components/ui/TimeLinks';

function MeetingConversation({ id, project }: { id: string; project?: string }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const detail = useMeeting(id);
  const ask = useAsk(id);
  const sending = useIsMutating({ mutationKey: ['ask', id] }) > 0;
  const [draft, setDraft] = useState('');
  const history = useRef<HTMLOListElement>(null);
  const meeting = detail.data;
  const messages = meeting?.chat ?? [];
  useEffect(() => {
    if (history.current) history.current.scrollTop = history.current.scrollHeight;
  }, [messages.length, sending]);

  if (detail.isLoading) return <p role="status" className="card p-6">{t('Loading...')}</p>;
  if (detail.error || !meeting) return <p role="alert" className="card p-6">{detail.error?.message || t('Meeting not found')}</p>;
  const meetingUrl = '/meetings/' + encodeURIComponent(id);
  function send(event: React.FormEvent) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || sending || !meeting?.segments.length) return;
    ask.mutate(question, { onSuccess: () => setDraft('') });
  }
  return <section aria-label={t('Chat history')} className="card ask-thread">
    <header className="ask-thread-head">
      <span className="accent-tile"><AudioLines size={19}/></span>
      <div className="min-w-0 flex-1"><h2 dir="auto" className="wrap-anywhere text-lg font-bold">{meeting.title}</h2>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--workspace-muted)]"><FolderKanban size={12}/>{project || t('No project')}</p>
      </div>
      <Link className="studio-link" to={meetingUrl + '?tab=ask'}>{t('Open meeting')}<ArrowUpRight size={14}/></Link>
    </header>

    {messages.length > 0 ? <ol tabIndex={0} aria-label={t('Messages')} ref={history} className="ask-history">
      {messages.map((message, index) => <li key={index} className={'ask-turn ' + (message.role === 'user' ? 'ask-question' : 'ask-answer')}>
        <span className="ask-author">{message.role === 'user' ? <MessageCircle size={13}/> : <Sparkles size={13}/>}
          {message.role === 'user' ? t('Question') : 'MeetScribe'}</span>
        <div className="ask-bubble" dir="auto">{message.role === 'assistant' ?
          <TimeLinks text={message.text} onSeek={seconds => navigate(meetingUrl + '?tab=transcript&t=' + seconds)}/> : message.text}</div>
      </li>)}
    </ol> : <div className="ask-blank"><span className="accent-tile"><MessagesSquare size={20}/></span>
      <h3>{t('Start a conversation')}</h3><p>{t('Ask about a decision, a task, or something said in this meeting.')}</p></div>}

    <div className="ask-composer">
      {ask.error && <p role="alert" className="mb-2 text-sm text-red-600 dark:text-red-300">{ask.error.message}</p>}
      {sending && <p role="status" className="mb-2 text-sm text-[var(--workspace-muted)]">{t('Reading the transcript...')}</p>}
      {meeting.segments.length ? <form onSubmit={send} className="flex items-end gap-2">
        <textarea rows={2} value={draft} readOnly={sending} onChange={e => setDraft(e.target.value)} dir="auto"
          aria-label={t('Ask this meeting')} placeholder={t('Ask this meeting')} className="input min-w-0 flex-1 resize-y"/>
        <button type="submit" className="btn-primary" disabled={sending || !draft.trim()}>
          {sending ? <Loader2 className="animate-spin" size={15}/> : <Send size={15} className="rtl:-scale-x-100"/>}{t('Send')}
        </button>
      </form> : <p className="text-sm text-[var(--workspace-muted)]">{t('Questions are available when the transcript is ready.')}</p>}
    </div>
  </section>;
}

export default function ProjectAskPage() {
  const { t, locale } = useI18n();
  const meetings = useMeetings();
  const projects = useProjects();
  const [params, setParams] = useSearchParams();
  const project = params.get('project') || '';
  const visible = (meetings.data ?? []).filter(m => !project || String(m.project_id) === project);
  const conversations = visible.filter(m => (m.chat_count ?? 0) > 0);
  const fresh = visible.filter(m => !m.chat_count && m.status === 'transcribed');
  const selected = visible.find(m => m.id === params.get('meeting')) ?? conversations[0] ?? fresh[0];
  const select = (id: string) => setParams(previous => {
    const next = new URLSearchParams(previous);
    next.set('meeting', id);
    return next;
  });
  const error = meetings.error || projects.error;
  return <div className="space-y-5">
    <header className="studio-hero"><PageArtwork variant="ask"/><p className="workspace-kicker">{t('Insights')}</p>
      <h1>{t('Project Ask')}</h1><p>{t('Revisit meeting conversations and ask a follow-up question.')}</p>
    </header>
    {error ? <p className="card p-5" role="alert">{error.message}</p> : meetings.isLoading || projects.isLoading ?
      <p className="card p-5" role="status">{t('Loading...')}</p> :
      <div className="ask-workspace">
        <aside className="card ask-index" aria-label={t('Meeting conversations')}>
          <div className="ask-index-head"><div className="flex items-center gap-2"><MessagesSquare size={17} className="text-[var(--workspace-link)]"/>
            <h2 className="font-bold">{t('Conversations')}</h2><span className="ask-count">{conversations.length.toLocaleString(locale)}</span></div>
            <div><span className="label">{t('Project')}</span><Select className="w-full" ariaLabel={t('Project')} value={project}
              options={[{ value: '', label: t('All projects') }, ...(projects.data || []).map(p => ({ value: String(p.id), label: p.name }))]}
              onChange={v => setParams(v ? { project: v } : {})} /></div>
          </div>
          {conversations.length ? <ul className="ask-meetings">{conversations.map(m => <li key={m.id}>
            <button type="button" onClick={() => select(m.id)} aria-current={selected?.id === m.id ? 'true' : undefined}>
              <strong dir="auto">{m.title}</strong>
              {m.chat_preview && <span dir="auto" className="ask-preview">{m.chat_preview}</span>}
              <small>{new Date(m.created_at + 'Z').toLocaleDateString(locale,{day:'numeric', month:'short',year:'numeric'})}
                {' · '}{t('{n} messages', {n:m.chat_count ?? 0})}</small>
              <ChevronRight size={14} className="ask-chevron rtl:rotate-180"/>
            </button>
          </li>)}</ul> : <p className="px-4 py-5 text-sm text-[var(--workspace-muted)]">{t('No saved conversations here yet.')}</p>}
          {fresh.length > 0 && <label className="ask-new"><span className="label">{t('Start a chat')}</span>
            <Select className="w-full" ariaLabel={t('Choose a meeting')} placeholder={t('Choose a meeting')}
              value={fresh.some(m => m.id === selected?.id) ? String(selected?.id) : ''}
              options={fresh.map(m => ({ value: String(m.id), label: m.title }))} onChange={v => select(v)} />
          </label>}
        </aside>
        {selected ? <MeetingConversation key={selected.id} id={selected.id} project={projects.data?.find(p => p.id===selected.project_id)?.name}/> :
          <section className="card ask-blank"><span className="accent-tile"><AudioLines size={20}/></span><h2>{t('No conversations to show')}</h2>
            <p>{t('Choose another project or open the meeting library.')}</p><Link className="studio-link" to="/meetings">{t('Meeting library')}<ArrowUpRight size={14}/></Link>
          </section>}
      </div>}
  </div>;
}
