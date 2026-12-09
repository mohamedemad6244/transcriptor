import PageArtwork from '../../components/ui/PageArtwork';
import React, { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight, AudioLines, ChevronRight, CircleHelp, CircleDollarSign, Clock, ListTodo, Loader2, Plus, UserPlus,
} from 'lucide-react';
import { useDashboardTasks, useOverview, useProjects } from '../../hooks/useApi';
import MeetingCueSheet from './MeetingCueSheet';
import StatCard from '../../components/ui/StatCard';
import WeeklyChart from '../../components/ui/WeeklyChart';
import Insights from '../../components/dashboard/Insights';
import OverviewDashboard from '../../components/dashboard/OverviewDashboard';
import NewMeetingModal from '../../components/meeting/NewMeetingModal';
import AssignModal from '../../components/tasks/AssignModal';
import { formatTime } from '../../utils/time';
import { useI18n } from '../../i18n';
import type { AddToast } from '../../App';
import { useAccess } from '../../services/access';
import { CostSummary, User } from '../../types';

interface OverviewPageProps {
  user: User;
  onOpen: (id: string) => void;
  addToast: AddToast;
}

function CostValue({ cost }: { cost: CostSummary }) {
  const { t } = useI18n();
  if (cost.total_cost === null) return <span className="text-base font-medium text-neutral-400">{t('Prices not set')}</span>;
  return <>${cost.total_cost.toFixed(2)}</>;
}

export default function OverviewPage({ user, onOpen, addToast }: OverviewPageProps) {
  const { t, locale } = useI18n();
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const analytics = pathname === '/analytics' || params.get('view') === 'analytics';
  const { data, isLoading, error } = useOverview();
  const { can, odooOn } = useAccess();
  const canAssign = can('odoo.send');
  const tasks = useDashboardTasks(canAssign);
  const { data: projects = [] } = useProjects();
  const [newOpen, setNewOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);

  if (isLoading) {
    return <div className="flex justify-center py-24 text-neutral-400"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  }
  if (error || !data) {
    return <p className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">{(error as Error)?.message || t('Something went wrong')}</p>;
  }

  const { totals, cost_this_month: cost } = data;
  const rankedProjects = projects.filter(project => project.minutes > 0).sort((a,b) => b.minutes - a.minutes);
  const recordedMinutes = rankedProjects.reduce((sum,project) => sum + project.minutes, 0);
  const openForAssign = (tasks.data || []).filter((task) => !task.assigned);

  const now = new Date();
  const greeting = now.getHours() < 12 ? 'Good morning, {name}.' : now.getHours() < 18 ? 'Good afternoon, {name}.' : 'Good evening, {name}.';
  const questions = data.open_questions ?? [];
  const attention = [
    ...data.open_tasks.slice(0, 1).map(task => ({ title: task.task, meeting: task.meeting_title, id: task.meeting_id, question: false })),
    ...questions.slice(0, 1).map(q => ({ title: q.text, meeting: q.meeting_title, id: q.meeting_id, question: true })),
    ...data.open_tasks.slice(1).map(task => ({ title: task.task, meeting: task.meeting_title, id: task.meeting_id, question: false })),
    ...questions.slice(1).map(q => ({ title: q.text, meeting: q.meeting_title, id: q.meeting_id, question: true })),
  ].slice(0, 3);
  return (
    <div className="space-y-5">
      <header className="studio-hero">
        <PageArtwork variant={analytics ? 'analytics' : 'overview'} />
        <p className="workspace-kicker">{now.toLocaleDateString(locale, {weekday:'long', day:'numeric', month:'long', year:'numeric'})}</p>
        <h1>{analytics ? t('Usage & analytics') : t(greeting, {name: (user.display_name || user.username).trim().split(/\s+/)[0]})}</h1>
        <p>{analytics ? t('Recorded time by project') : t('Your meetings, decisions and next steps in one place.')}</p>
        {!analytics && <button onClick={() => setNewOpen(true)} className="studio-hero-action"><Plus size={16} />{t('New meeting')}</button>}
      </header>
      {!analytics && <>
        <OverviewDashboard data={data} projects={projects} odooOn={odooOn} />
        <MeetingCueSheet tasks={data.open_tasks} />
        {canAssign && openForAssign.length > 0 && <button className="btn-secondary" onClick={() => setAssignOpen(true)}><UserPlus size={16}/>{t('Assign to Odoo')}</button>}
      </>}

      {analytics && <>
        <section className="grid items-start gap-4 md:grid-cols-2">
          <StatCard label={t('Hours transcribed')} value={totals.hours} icon={<Clock size={20} />} tone="sky" />
          <StatCard
            label={t('Cost this month')}
            value={<CostValue cost={cost} />}
            icon={<CircleDollarSign className="h-5 w-5" />}
            tone="emerald"
            hint={t('{minutes} audio min · {tokens}k tokens', {
              minutes: Math.round(cost.audio_minutes),
              tokens: Math.round((cost.input_tokens + cost.output_tokens) / 1000),
            })}
          />
        </section>
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className="card flex flex-col !rounded-2xl p-5 shadow-sm">
          <WeeklyChart weeks={data.weekly} />
        </section>
          <section className="card min-w-0 p-4">
            <h2 className="text-sm font-bold">{t('Recorded time by project')}</h2>
            <p className="my-1 text-3xl font-extrabold tabular-nums">{Math.round(recordedMinutes).toLocaleString(locale)} <span className="text-sm text-neutral-500 dark:text-neutral-400">{t('min')}</span></p>
            {rankedProjects.length === 0 ? <p className="text-xs text-neutral-500 dark:text-neutral-400">{t('No project recordings yet.')}</p> :
              rankedProjects.slice(0, 2).map((project,i) => <div key={project.id} className="mt-2">
                <div className="flex justify-between gap-2 text-xs font-semibold"><span dir="auto" className="truncate">{project.name}</span><span>{Math.round(project.minutes).toLocaleString(locale)}</span></div>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800"><div className={'h-full rounded-full ' + (i ? 'bg-sky-500' : 'bg-blue-600')} style={{width: (project.minutes / recordedMinutes * 100) + '%'}} /></div>
              </div>)}
          </section>
        </div>
        {data.insights && <Insights data={data.insights} />}
      </>}

      {newOpen && <NewMeetingModal onClose={() => setNewOpen(false)} onCreated={(id) => { setNewOpen(false); onOpen(id); }} addToast={addToast} />}
      {assignOpen && (
        <AssignModal
          tasks={openForAssign}
          onClose={() => setAssignOpen(false)}
          onDone={(count) => {
            setAssignOpen(false);
            addToast('success', t('Assigned'), t(count === 1 ? '{n} task created in Odoo.' : '{n} tasks created in Odoo.', { n: count }));
          }}
          onError={(m) => addToast('error', 'Odoo', m)}
        />
      )}
    </div>
  );
}
