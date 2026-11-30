import React, { useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink, KanbanSquare, RefreshCw, UserPlus } from 'lucide-react';
import { useDashboardTasks } from '../../hooks/useApi';
import { DashboardTask, User } from '../../types';
import AssignModal from '../../components/tasks/AssignModal';
import EmptyState from '../../components/ui/EmptyState';
import { useI18n } from '../../i18n';

interface TasksPageProps {
  user: User;
  addToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export default function TasksPage({ user, addToast }: TasksPageProps) {
  const { t: tr } = useI18n();
  const tasks = useDashboardTasks(true);
  const [assignOpen, setAssignOpen] = useState(false);
  const canAssign = user.role === 'admin' || user.role === 'manager';

  const items = tasks.data || [];
  const grouped = useMemo(() => {
    const map = new Map<string, { title: string; tasks: DashboardTask[] }>();
    for (const t of items) {
      if (!map.has(t.meeting_id)) map.set(t.meeting_id, { title: t.meeting_title, tasks: [] });
      map.get(t.meeting_id)!.tasks.push(t);
    }
    return [...map.entries()];
  }, [items]);

  const open = items.filter((t) => !t.assigned);
  const done = items.filter((t) => t.assigned);

  return (
    <div>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-neutral-900 dark:text-neutral-100">
            <KanbanSquare className="h-5 w-5 text-indigo-600 dark:text-indigo-400" /> {tr('Tasks')}
          </h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            {tr('{open} open · {done} assigned, from action items across your meetings.', { open: open.length, done: done.length })}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => tasks.refetch()} className="btn-secondary !py-1.5 text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${tasks.isFetching ? 'animate-spin' : ''}`} /> {tr('Refresh')}
          </button>
          {canAssign && (
            <button onClick={() => setAssignOpen(true)} disabled={open.length === 0} className="btn-primary !py-1.5 text-xs">
              <UserPlus className="h-3.5 w-3.5" /> {tr('Assign to Odoo')}
            </button>
          )}
        </div>
      </header>

      {tasks.isLoading && (
        <div className="flex justify-center py-16 text-neutral-400">
          <RefreshCw className="h-5 w-5 animate-spin" />
        </div>
      )}
      {tasks.error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          {(tasks.error as Error).message}
        </p>
      )}
      {!tasks.isLoading && items.length === 0 && (
        <EmptyState
          icon={<KanbanSquare className="h-5 w-5" />}
          title={tr('No action items yet')}
          description={tr('Open a meeting and generate its summary first. Action items from all meetings show up here.')}
        />
      )}

      <div className="space-y-5">
        {grouped.map(([meetingId, group]) => (
          <section key={meetingId} className="card p-4">
            <h2 dir="auto" className="mb-3 text-start text-sm font-semibold text-neutral-700 dark:text-neutral-300">
              {group.title}
            </h2>
            <ul className="space-y-2">
              {group.tasks.map((t, i) => (
                <li
                  key={i}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-neutral-100 px-3 py-2 text-sm dark:border-neutral-800"
                >
                  {t.assigned ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <span className="h-4 w-4 shrink-0 rounded-full border-2 border-neutral-300 dark:border-neutral-600" />
                  )}
                  <span dir="auto" className="min-w-0 flex-1 text-start text-neutral-800 dark:text-neutral-200">{t.task}</span>
                  {t.owner && (
                    <span className="chip bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">{t.owner}</span>
                  )}
                  {t.due && (
                    <span className="chip bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">{t.due}</span>
                  )}
                  {t.assigned && (
                    <a
                      href={t.odoo_task_url || '#'}
                      target="_blank"
                      rel="noreferrer"
                      className="chip bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
                    >
                      {t.assignee_name || tr('Assigned')} <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {assignOpen && (
        <AssignModal
          tasks={open}
          onClose={() => setAssignOpen(false)}
          onDone={(count) => {
            setAssignOpen(false);
            addToast('success', tr('Assigned'), tr(count === 1 ? '{n} task created in Odoo.' : '{n} tasks created in Odoo.', { n: count }));
          }}
          onError={(m) => addToast('error', 'Odoo', m)}
        />
      )}
    </div>
  );
}
