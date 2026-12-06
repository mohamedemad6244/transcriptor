import ProjectMeetingFilters from './ProjectMeetingFilters';
import PageArtwork from '../../components/ui/PageArtwork';
import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, CircleHelp } from 'lucide-react';
import { useMeetings, useOverview, useProjects } from '../../hooks/useApi';
import { useI18n } from '../../i18n';

export default function ProjectReviewPage() {
  const { t } = useI18n();
  const projects = useProjects();
  const meetings = useMeetings();
  const overview = useOverview();
  const [params] = useSearchParams();
  const selected = params.get('project') || '';
  const projectMeetings = (meetings.data ?? []).filter(m => !selected || String(m.project_id) === selected);
  const choices = new Map(projectMeetings.map(m => [m.id, m.title]));
  const requested = params.get('meeting') ?? '';
  const meeting = choices.has(requested) ? requested : '';
  const visible = meeting ? projectMeetings.filter(m => m.id === meeting) : projectMeetings;
  const ids = new Set(visible.map(m => m.id));
  const questions = (overview.data?.open_questions ?? []).filter(q => ids.has(q.meeting_id));
  const rows = [
    ...questions.map(q => ({ text:q.text, sub:q.meeting_title, id:q.meeting_id, tab:'summary' })),
    ...visible.filter(m => (m.unclear ?? 0) > 0).map(m => ({ text:m.title, sub:t('Clarifications needed') + ' · ' + m.unclear, id:m.id, tab:'requirements' })),
  ];
  const error = meetings.error || projects.error || overview.error;
  return <div className="space-y-5">
    <header className="studio-hero">
        <PageArtwork variant="gaps" />
        <p className="workspace-kicker">{t('Workspace')}</p>
      <h1>{t('Requirement gaps')}</h1><p>{t('Review open questions and unclear requirements from your meetings.')}</p>
    </header>
    <ProjectMeetingFilters projects={projects.data ?? []} meetings={choices} project={selected} meeting={meeting} />
    <section className="card studio-panel"><h2 className="studio-heading">{t('Needs your attention')}</h2>
      {error ? <p role="alert">{error.message}</p> : meetings.isLoading || projects.isLoading || overview.isLoading ? <p role="status">{t('Loading...')}</p> : rows.length ? rows.map((r,i) =>
      <Link key={i} className="studio-row" to={'/meetings/' + r.id + '?tab=' + r.tab}>
        <span className="studio-tile peach"><CircleHelp size={17}/></span>
        <span><strong dir="auto">{r.text}</strong><small dir="auto">{r.sub}</small></span><ChevronRight size={15} className="ms-auto rtl:rotate-180"/>
      </Link>) : <p className="studio-empty">{t('Nothing needs your attention.')}</p>}
    </section>
  </div>;
}
