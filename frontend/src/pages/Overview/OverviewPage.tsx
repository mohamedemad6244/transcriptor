import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlarmClock, ArrowRight, AudioLines, CheckCircle2, CircleDollarSign, Clock, FileAudio, FileVideo, ListTodo, Loader2, Plus, UserPlus,
} from 'lucide-react';
import { useDashboardTasks, useOverview } from '../../hooks/useApi';
import StatCard from '../../components/ui/StatCard';
import WeeklyChart from '../../components/ui/WeeklyChart';
import EmptyState from '../../components/ui/EmptyState';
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
      <header className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-600 p-6 text-white shadow-lg shadow-indigo-600/20">
        <div className="absolute -end-10 -top-10 h-40 w-40 rounded-full bg-white/10" />
        <div className="absolute -bottom-16 end-24 h-40 w-40 rounded-full bg-white/5" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-indigo-100">{today}</p>
            <h1 className="mt-1 text-2xl font-semibold">{t(greetingKey(new Date().getHours()), { name })}</h1>
            <p className="mt-1 text-sm text-indigo-100">
              {totals.in_progress > 0
                ? t('{n} meetings are being transcribed right now.', { n: totals.in_progress })
                : totals.open_tasks > 0
                  ? t('{n} action items are waiting for an owner.', { n: totals.open_tasks })
                  : t('Everything is up to date.')}
            </p>
          </div>
          <button onClick={() => setNewOpen(true)} className="btn bg-white font-semibold text-indigo-700 shadow-sm hover:bg-indigo-50">
            <Plus className="h-4 w-4" /> {t('New meeting')}
          </button>
        </div>
      </header>

      {/* Counters */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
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

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Activity */}
        <section className="card flex flex-col p-5 lg:col-span-3">
          <WeeklyChart weeks={data.weekly} />
        </section>

        {/* Open tasks */}
        <section className="card flex flex-col p-5 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t('Waiting for an owner')}</h3>
            {canAssign && openForAssign.length > 0 && (
              <button onClick={() => setAssignOpen(true)} className="btn-secondary !py-1 text-xs">
                <UserPlus className="h-3.5 w-3.5" /> {t('Assign to Odoo')}
              </button>
            )}
          </div>
          {data.open_tasks.length === 0 ? (
            <p className="flex flex-1 items-center justify-center gap-2 py-6 text-sm text-neutral-400">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" /> {t('No open action items')}
            </p>
          ) : (
            <ul className="max-h-[28rem] space-y-2 overflow-y-auto pe-1">
              {data.open_tasks.map((task, i) => (
                <li key={i}>
                  <button
                    onClick={() => navigate(`/meetings/${task.meeting_id}?tab=summary`)}
                    className="w-full rounded-lg border border-neutral-100 px-3 py-2 text-start hover:border-indigo-200 hover:bg-indigo-50/40 dark:border-neutral-800 dark:hover:border-indigo-500/30 dark:hover:bg-indigo-500/5"
                  >
                    <span dir="auto" className="block text-start text-sm text-neutral-800 dark:text-neutral-200">{task.task}</span>
                    <span className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-neutral-400">
                      <span dir="auto" className="truncate">{task.meeting_title}</span>
                      {task.owner && <span>· {task.owner}</span>}
                      {task.due && <span className="inline-flex items-center gap-0.5"><AlarmClock className="h-3 w-3" /> {task.due}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Recent meetings */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t('Recent meetings')}</h2>
          <button onClick={() => navigate('/meetings')} className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">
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
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {data.recent_meetings.map((m) => (
              <button
                key={m.id}
                onClick={() => onOpen(m.id)}
                className="card group flex flex-col p-4 text-start transition-all hover:-translate-y-0.5 hover:shadow-md"
              >
                <span className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
                    {m.has_video ? <FileVideo className="h-4 w-4" /> : <FileAudio className="h-4 w-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span dir="auto" className="block truncate text-start text-sm font-medium text-neutral-900 dark:text-neutral-100">{m.title}</span>
                    <span className="mt-0.5 block text-xs text-neutral-400">
                      {new Date(m.created_at + 'Z').toLocaleDateString(locale, { month: 'short', day: 'numeric' })}
                      {m.duration ? ` · ${formatTime(m.duration)}` : ''}
                    </span>
                  </span>
                </span>
                {m.summary_excerpt && (
                  <span dir="auto" className="mt-3 line-clamp-2 text-start text-xs leading-5 text-neutral-500 dark:text-neutral-400">{m.summary_excerpt}</span>
                )}
                <span className="mt-3 flex items-center justify-between gap-2">
                  <StatusBadge meeting={m} withBar />
                  {!!m.open_action_items && (
                    <span className="chip bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                      {t('{n} open tasks', { n: m.open_action_items })}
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
