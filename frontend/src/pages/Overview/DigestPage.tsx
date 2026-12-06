import ProjectMeetingFilters from './ProjectMeetingFilters';
import PageArtwork from '../../components/ui/PageArtwork';
import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { useProjects, useWeeklyDigest } from '../../hooks/useApi';
import { useI18n } from '../../i18n';
import { parseTime } from '../../utils/time';

const groups = [
  { kind: 'decision', title: 'Decisions', badge: 'Decision', tone: 'mint' },
  { kind: 'task', title: 'Action items', badge: 'Task', tone: 'sky' },
  { kind: 'question', title: 'Open questions', badge: 'Open question', tone: 'peach' },
] as const;

export default function DigestPage() {
  const { t, locale } = useI18n();
  const projects = useProjects();
  const digest = useWeeklyDigest();
  const [params] = useSearchParams();
  const portfolio = projects.data ?? [];
  const selected = params.get('project') ?? String(portfolio[0]?.id ?? 'all');
  const current = portfolio.find(p => String(p.id) === selected);
  const projectOutcomes = (digest.data?.outcomes ?? []).filter(item => !current || item.project_id === current.id);
  const meetings = new Map(projectOutcomes.map(item => [item.meeting_id, item.meeting_title]));
  const meetingId = params.get('meeting') ?? '';
  const selectedMeeting = meetings.has(meetingId) ? meetingId : '';
  const results = selectedMeeting ? projectOutcomes.filter(item => item.meeting_id === selectedMeeting) : projectOutcomes;

  const formatDay = (value: string) => new Date(value + 'T12:00:00').toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  const error = digest.error || projects.error;
  return <div className="space-y-5">
    <header className="studio-hero">
        <PageArtwork variant="digest" />
      <p className="workspace-kicker">{t('Weekly digest')}{digest.data && ' / ' + formatDay(digest.data.start) + ' – ' + formatDay(digest.data.end)}</p>
      <h1>{meetings.get(selectedMeeting) ?? current?.name ?? t('All projects')}</h1>
      <p>{t('The decisions, commitments and open questions from this week.')}</p>
    </header>
    <ProjectMeetingFilters projects={portfolio} meetings={meetings} project={current ? selected : 'all'} meeting={selectedMeeting} allProjects="all" />
    {error ? <div role="alert" className="card p-5">{error.message} <button className="btn-secondary" onClick={() => {void digest.refetch(); void projects.refetch();}}>{t('Retry')}</button></div> :
      digest.isLoading || projects.isLoading ? <p role="status">{t('Loading...')}</p> :
      <div className="grid items-start gap-4 lg:grid-cols-3">{groups.map(group => {
        const entries = results.filter(item => item.kind === group.kind);
        return <section key={group.kind} className="card min-w-0 p-5"><h2 className="studio-heading">{t(group.title)}</h2>
          {entries.length === 0 && <p className="py-4 text-sm text-[var(--workspace-muted)]">{t('None this week.')}</p>}
          {entries.map((item,i) => {
            const raw = item.time || item.text.match(/\[((?:\d+:)?\d+:[0-5]\d)\]/)?.[1];
            const stamp = raw?.replace(/^\[|\]$/g,'');
            const timed = stamp && /^(?:\d+:)?\d+:[0-5]\d$/.test(stamp);
            const to = '/meetings/' + encodeURIComponent(item.meeting_id) + (timed ? '?tab=transcript&t=' + parseTime(stamp) : '?tab=summary');
            return <article key={item.meeting_id + '-' + i} className="digest-entry">
              <span className={'studio-tag ' + group.tone}>{t(group.badge)}</span>
              <h3 dir="auto" className="my-2 wrap-anywhere text-sm font-bold">{item.text}</h3>
              {item.kind === 'task' && <p className="mb-2 text-xs text-[var(--workspace-muted)]">{item.owner || t('Unassigned')} · {item.due || t('No date')}</p>}
              <Link className="studio-link" to={to}>{timed && stamp + ' · '}{item.meeting_title}<ArrowUpRight size={13}/></Link>
            </article>;
          })}
        </section>;
      })}</div>}
  </div>;
}
