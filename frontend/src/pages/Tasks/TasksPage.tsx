import React, { useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink, KanbanSquare, RefreshCw, UserPlus } from 'lucide-react';
import { useDashboardTasks } from '../../hooks/useApi';
import { DashboardTask, User } from '../../types';
import AssignModal from '../../components/tasks/AssignModal';

interface TasksPageProps {
  user: User;
  addToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export default function TasksPage({ user, addToast }: TasksPageProps) {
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
    <div className="mx-auto max-w-4xl px-4 py-6" dir="ltr">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <KanbanSquare className="h-6 w-6 text-indigo-600" />
          <h1 className="text-xl font-bold">Tasks Dashboard</h1>
          <span className="text-sm text-slate-400">{open.length} open · {done.length} assigned</span>
        </div>
        <div className="flex gap-2">
          <button onClick={() => tasks.refetch()} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50">
            <RefreshCw className={`h-3.5 w-3.5 ${tasks.isFetching ? 'animate-spin' : ''}`} /> Refresh
          </button>
          {canAssign && (
            <button
              onClick={() => setAssignOpen(true)}
              disabled={open.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5" /> Assign to Odoo
            </button>
          )}
        </div>
      </div>

      {tasks.isLoading && <p className="text-sm text-slate-400">Loading tasks...</p>}
      {tasks.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{(tasks.error as Error).message}</p>}
      {!tasks.isLoading && items.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No action items yet. Open a meeting and generate its summary first.
        </div>
      )}

      <div className="space-y-5">
        {grouped.map(([meetingId, group]) => (
          <section key={meetingId} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-bold text-slate-700">{group.title}</h2>
            <ul className="space-y-2">
              {group.tasks.map((t, i) => (
                <li key={i} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-100 px-3 py-2 text-sm">
                  {t.assigned ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <span className="h-4 w-4 shrink-0 rounded-full border-2 border-slate-300" />
                  )}
                  <span className="flex-1">{t.task}</span>
                  {t.owner && <span className="rounded bg-slate-100 px-1.5 text-xs text-slate-600">{t.owner}</span>}
                  {t.due && <span className="rounded bg-amber-100 px-1.5 text-xs text-amber-700">{t.due}</span>}
                  {t.assigned && (
                    <a
                      href={t.odoo_task_url || '#'}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 text-xs text-emerald-700 hover:bg-emerald-100"
                    >
                      {t.assignee_name || 'Assigned'} <ExternalLink className="h-3 w-3" />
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
            addToast('success', 'Assigned', `${count} task${count === 1 ? '' : 's'} created in Odoo.`);
          }}
          onError={(m) => addToast('error', 'Odoo', m)}
        />
      )}
    </div>
  );
}
