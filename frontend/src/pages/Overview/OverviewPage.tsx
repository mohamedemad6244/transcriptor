import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlarmClock, ArrowRight, AudioLines, CheckCircle2, CircleDollarSign, Clock, FileAudio, FileVideo, ListTodo, Loader2, Plus, Sparkles, UserPlus,
} from 'lucide-react';
import { useDashboardTasks, useOverview, useProjects } from '../../hooks/useApi';
import StatCard from '../../components/ui/StatCard';
import WeeklyChart from '../../components/ui/WeeklyChart';
import EmptyState from '../../components/ui/EmptyState';
import ProjectBadge from '../../components/ui/ProjectBadge';
import Insights from '../../components/dashboard/Insights';
import StatusBadge from '../../components/meeting/StatusBadge';
import NewMeetingModal from '../../components/meeting/NewMeetingModal';
import AssignModal from '../../components/tasks/AssignModal';
import { formatTime } from '../../utils/time';
import { useI18n } from '../../i18n';
import type { AddToast } from '../../App';
import { CostSummary, User } from '../../types';

interface OverviewPageProps {
  user: User;
  onOpen: (id: string) => void;
  addToast: AddToast;
}

function greetingKey(hour: number) {
  if (hour < 12) return 'Good morning, {name}';
  if (hour < 18) return 'Good afternoon, {name}';
  return 'Good evening, {name}';
}

function CostValue({ cost }: { cost: CostSummary }) {
  const { t } = useI18n();
  if (cost.total_cost === null) return <span className="text-base font-medium text-neutral-400">{t('Prices not set')}</span>;
  return <>${cost.total_cost.toFixed(2)}</>;
}

export default function OverviewPage({ user, onOpen, addToast }: OverviewPageProps) {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const { data, isLoading, error } = useOverview();
  const canAssign = user.role === 'admin' || user.role === 'manager';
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
  const name = (user.display_name || user.username).split(' ')[0];
  const today = new Date().toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const openForAssign = (tasks.data || []).filter((task) => !task.assigned);

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-neutral-500 dark:text-neutral-400">{today}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">{t(greetingKey(new Date().getHours()), { name })}</h1>
          <p className="mt-1.5 flex items-center gap-2 text-sm text-neutral-600 dark:text-neutral-300">
            <span className={`h-2 w-2 rounded-full ${totals.in_progress > 0 ? 'animate-pulse bg-blue-500' : totals.open_tasks > 0 ? 'bg-amber-500' : 'bg-emerald-500'}`} />
            {totals.in_progress > 0
              ? t('{n} meetings are being transcribed right now.', { n: totals.in_progress })
              : totals.open_tasks > 0
                ? t('{n} action items are waiting for an owner.', { n: totals.open_tasks })
                : t('Everything is up to date.')}
          </p>
        </div>
        <button onClick={() => setNewOpen(true)} className="btn-primary !px-5 !py-2.5">
          <Plus className="h-4 w-4" /> {t('New meeting')}
        </button>
      </header>

      {/* Counters */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t('Meetings')}
          value={totals.meetings}
          icon={<AudioLines className="h-5 w-5" />}
          hint={totals.failed > 0 ? t('{n} failed', { n: totals.failed }) : t('{n} ready', { n: totals.transcribed })}
          onClick={() => navigate('/meetings')}
        />
        <StatCard label={t('Hours transcribed')} value={totals.hours} icon={<Clock className="h-5 w-5" />} tone="sky" />
        <StatCard
          label={t('Open action items')}
          value={totals.open_tasks}
          icon={<ListTodo className="h-5 w-5" />}
          tone={totals.overdue_tasks > 0 ? 'rose' : 'amber'}
          hint={
            totals.overdue_tasks > 0
              ? t('{n} overdue in Odoo', { n: totals.overdue_tasks })
              : totals.due_this_week > 0 ? t('{n} due this week', { n: totals.due_this_week }) : undefined
          }
          onClick={() => navigate('/tasks')}
        />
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

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Activity */}
        <section className="card flex flex-col !rounded-2xl p-5 shadow-sm">
          <WeeklyChart weeks={data.weekly} />
        </section>

        {/* Open tasks */}
        <section className="card flex flex-col !rounded-2xl p-5 shadow-sm">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">{t('Waiting for an owner')}</h3>
              <p className="mt-0.5 text-sm text-neutral-500 dark:text-neutral-400">{t('{n} action items not in Odoo yet', { n: totals.open_tasks })}</p>
            </div>
            {canAssign && openForAssign.length > 0 && (
              <button onClick={() => setAssignOpen(true)} className="btn-secondary !py-1.5 text-sm">
                <UserPlus className="h-4 w-4" /> {t('Assign to Odoo')}
              </button>
            )}
          </div>
          {data.open_tasks.length === 0 ? (
            <p className="flex flex-1 items-center justify-center gap-2 py-6 text-sm text-neutral-400">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" /> {t('No open action items')}
            </p>
          ) : (
            <>
              <ul className="flex-1 divide-y divide-neutral-100 dark:divide-neutral-800">
                {data.open_tasks.slice(0, 4).map((task, i) => (
                  <li key={i}>
                    <button
                      dir={/[\u0600-\u06FF]/.test(task.task.slice(0, 40)) ? 'rtl' : 'ltr'}
                      onClick={() => navigate(`/meetings/${task.meeting_id}?tab=summary`)}
                      className="flex w-full items-start gap-3 rounded-lg px-2 py-2 text-start hover:bg-neutral-50 dark:hover:bg-neutral-800/50"
                    >
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-1 text-sm font-medium leading-6 text-neutral-800 dark:text-neutral-200">{task.task}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-neutral-500 dark:text-neutral-400">
                          <span dir="auto" className="max-w-[14rem] truncate">{task.meeting_title}</span>
                          {task.owner && <span>· {task.owner}</span>}
                          {task.due && <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400"><AlarmClock className="h-3 w-3" /> {task.due}</span>}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <button onClick={() => navigate('/tasks')} className="mt-auto inline-flex items-center justify-center gap-1 rounded-xl border border-neutral-200 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50 dark:border-neutral-700 dark:text-blue-400 dark:hover:bg-blue-500/10">
                {t('See all {n} in Tasks', { n: totals.open_tasks })} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </button>
            </>
          )}
        </section>
      </div>

      {data.insights && <Insights data={data.insights} />}

      {/* Recent meetings */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">{t('Recent meetings')}</h2>
          <button onClick={() => navigate('/meetings')} className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
            {t('View all')} <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
          </button>
        </div>
        {data.recent_meetings.length === 0 ? (
          <EmptyState
            icon={<AudioLines className="h-5 w-5" />}
            title={t('No meetings yet')}
            description={t('Upload a recording or record a meeting to get your first transcript, summary and action items.')}
            action={<button onClick={() => setNewOpen(true)} className="btn-primary mt-4"><Plus className="h-4 w-4" /> {t('New meeting')}</button>}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {data.recent_meetings.map((m) => (
              <button
                key={m.id}
                onClick={() => onOpen(m.id)}
                className="card group flex flex-col !rounded-2xl p-5 text-start shadow-sm transition hover:border-blue-300 hover:shadow-md"
              >
                <span className="mb-1 flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-blue-500/20 dark:text-blue-300">
                    {m.has_video ? <FileVideo className="h-4 w-4" /> : <FileAudio className="h-4 w-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span dir="auto" className="block truncate text-start text-[15px] font-semibold text-neutral-900 group-hover:text-blue-600 dark:text-neutral-100">{m.title}</span>
                    <span className="mt-0.5 block text-xs text-neutral-400">
                      {new Date(m.created_at + 'Z').toLocaleDateString(locale, { month: 'short', day: 'numeric' })}
                      {m.duration ? ` · ${formatTime(m.duration)}` : ''}
                    </span>
                  </span>
                </span>
                {m.status !== 'transcribed' ? (
                  <span className="mt-4 block"><StatusBadge meeting={m} withBar /></span>
                ) : (
                  <>
                    {m.has_summary ? (
                      <span dir="auto" className="mt-3 line-clamp-2 text-start text-sm leading-6 text-neutral-600 dark:text-neutral-300">{m.summary_excerpt}</span>
                    ) : (
                      <span className="mt-3 flex items-center gap-2 rounded-xl border border-dashed border-neutral-300 px-3 py-2 text-xs text-neutral-500 dark:border-neutral-700">
                        <Sparkles className="h-3.5 w-3.5 text-violet-500" /> {t('No summary yet. Open it to summarize.')}
                      </span>
                    )}
                    <span className="mt-4 grid grid-cols-3 gap-2 text-center">
                      {[
                        { label: t('Open tasks'), value: m.action_items ? `${m.open_action_items}/${m.action_items}` : '–', tone: m.open_action_items ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400' },
                        { label: t('Requirements'), value: m.requirements || '–', tone: 'text-blue-600 dark:text-blue-400' },
                        { label: t('Unclear'), value: m.unclear || '–', tone: m.unclear ? 'text-red-600 dark:text-red-400' : 'text-neutral-400' },
                      ].map((x) => (
                        <span key={x.label} className="block rounded-xl bg-neutral-50 px-2 py-2 dark:bg-neutral-800/50">
                          <span className={`block text-lg font-bold leading-6 tabular-nums ${x.tone}`}>{x.value}</span>
                          <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">{x.label}</span>
                        </span>
                      ))}
                    </span>
                  </>
                )}
                <span className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                  <ProjectBadge project={projects.find((p) => p.id === m.project_id)} />
                  {m.owner_name && (
                    <span className="ms-auto inline-flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-100 text-[10px] font-bold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">{m.owner_name[0]?.toUpperCase()}</span>
                      {m.owner_name}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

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
