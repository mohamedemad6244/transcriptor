import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlarmClock, CheckCircle2, ExternalLink, KanbanSquare, PlayCircle, RefreshCw, Search, Send, UserRound, X } from 'lucide-react';
import { useDashboardTasks, useProjects } from '../../hooks/useApi';
import AssignModal from '../../components/tasks/AssignModal';
import EmptyState from '../../components/ui/EmptyState';
import ProjectBadge from '../../components/ui/ProjectBadge';
import { parseTime } from '../../utils/time';
import { useI18n } from '../../i18n';
import { DashboardTask, User } from '../../types';

interface TasksPageProps {
  user: User;
  addToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

type Status = 'open' | 'sent' | 'all';
const keyOf = (task: DashboardTask) => `${task.meeting_id}::${task.task}`;

export default function TasksPage({ user, addToast }: TasksPageProps) {
  const { t: tr, locale } = useI18n();
  const tasks = useDashboardTasks(true);
  const { data: projects = [] } = useProjects();
  const canAssign = user.role === 'admin' || user.role === 'manager';

  const [status, setStatus] = useState<Status>('open');
  const [projectFilter, setProjectFilter] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState<DashboardTask[] | null>(null);

  const items = tasks.data || [];
  const counts = { open: items.filter((x) => !x.assigned).length, sent: items.filter((x) => x.assigned).length, all: items.length };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((x) =>
      (status === 'all' || (status === 'open' ? !x.assigned : x.assigned))
      && (!projectFilter || (projectFilter === 'none' ? !x.project_id : String(x.project_id) === projectFilter))
      && (!q || x.task.toLowerCase().includes(q) || x.meeting_title.toLowerCase().includes(q) || (x.owner || '').toLowerCase().includes(q)));
  }, [items, status, projectFilter, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, DashboardTask[]>();
    for (const x of visible) map.set(x.meeting_id, [...(map.get(x.meeting_id) || []), x]);
    return [...map.values()];
  }, [visible]);

  const selectable = visible.filter((x) => !x.assigned);
  const chosen = items.filter((x) => selected.has(keyOf(x)) && !x.assigned);
  const allChosen = selectable.length > 0 && selectable.every((x) => selected.has(keyOf(x)));

  const toggle = (task: DashboardTask) => setSelected((old) => {
    const next = new Set(old);
    if (next.has(keyOf(task))) next.delete(keyOf(task)); else next.add(keyOf(task));
    return next;
  });
  const toggleAll = () => setSelected(allChosen ? new Set() : new Set(selectable.map(keyOf)));

  // Preselect the Odoo project when every chosen task comes from the same linked project.
  const defaultOdooProject = (list: DashboardTask[]) => {
    const ids = [...new Set(list.map((x) => x.project_id ?? null))];
    if (ids.length !== 1 || ids[0] === null) return null;
    return projects.find((p) => p.id === ids[0])?.odoo_project_id ?? null;
  };

  const meetingLink = (task: DashboardTask) => {
    const seconds = task.time ? parseTime(task.time) : 0;
    return `/meetings/${task.meeting_id}?tab=transcript${seconds ? `&t=${seconds}` : ''}`;
  };

  return (
    <div className="pb-20">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-neutral-900 dark:text-neutral-100">
            <KanbanSquare className="h-5 w-5 text-indigo-600 dark:text-indigo-400" /> {tr('Tasks')}
          </h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            {tr('Action items from your meetings. Pick the ones to send to Odoo.')}
          </p>
        </div>
        <button onClick={() => tasks.refetch()} className="btn-secondary !py-1.5 text-xs">
          <RefreshCw className={`h-3.5 w-3.5 ${tasks.isFetching ? 'animate-spin' : ''}`} /> {tr('Refresh')}
        </button>
      </header>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-lg border border-neutral-300 text-xs dark:border-neutral-700">
          {(['open', 'sent', 'all'] as Status[]).map((key) => (
            <button
              key={key}
              onClick={() => { setStatus(key); setSelected(new Set()); }}
              className={`px-3 py-2 ${status === key ? 'bg-indigo-600 font-semibold text-white' : 'bg-white text-neutral-600 hover:bg-neutral-50 dark:bg-neutral-900 dark:text-neutral-300'}`}
            >
              {tr({ open: 'Open', sent: 'In Odoo', all: 'All' }[key])} <span className="opacity-60">{counts[key]}</span>
            </button>
          ))}
        </div>
        {projects.length > 0 && (
          <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="input !w-auto !py-2 text-xs">
            <option value="">{tr('All projects')}</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            <option value="none">{tr('No project')}</option>
          </select>
        )}
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-neutral-400" />
          <input dir="auto" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr('Search tasks, owners or meetings')} className="input !ps-9" />
        </div>
        {canAssign && selectable.length > 0 && (
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-900">
            <input type="checkbox" checked={allChosen} onChange={toggleAll} /> {tr('Select all shown')}
          </label>
        )}
      </div>

      {tasks.isLoading && <div className="flex justify-center py-16 text-neutral-400"><RefreshCw className="h-5 w-5 animate-spin" /></div>}
      {tasks.error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">{(tasks.error as Error).message}</p>
      )}
      {!tasks.isLoading && items.length === 0 && (
        <EmptyState
          icon={<KanbanSquare className="h-5 w-5" />}
          title={tr('No action items yet')}
          description={tr('Open a meeting and generate its summary first. Action items from all meetings show up here.')}
        />
      )}
      {!tasks.isLoading && items.length > 0 && visible.length === 0 && (
        <p className="py-12 text-center text-sm text-neutral-400">{tr('No tasks match these filters.')}</p>
      )}

      <div className="space-y-4">
        {grouped.map((group) => {
          const first = group[0];
          const project = projects.find((p) => p.id === first.project_id);
          return (
            <section key={first.meeting_id} className="card overflow-hidden">
              <div className="flex flex-wrap items-center gap-2 border-b border-neutral-100 bg-neutral-50/60 px-4 py-2.5 dark:border-neutral-800 dark:bg-neutral-800/30">
                <Link to={`/meetings/${first.meeting_id}?tab=summary`} dir="auto" className="min-w-0 flex-1 truncate text-start text-sm font-semibold text-neutral-800 hover:text-indigo-600 dark:text-neutral-200">
                  {first.meeting_title}
                </Link>
                <ProjectBadge project={project} />
                {first.meeting_date && (
                  <span className="text-xs text-neutral-400">{new Date(first.meeting_date + 'Z').toLocaleDateString(locale, { month: 'short', day: 'numeric' })}</span>
                )}
              </div>
              <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {group.map((task) => {
                  const isSelected = selected.has(keyOf(task));
                  return (
                    <li
                      key={keyOf(task)}
                      className={`group flex flex-wrap items-start gap-3 px-4 py-3 transition-colors ${isSelected ? 'bg-indigo-50/70 dark:bg-indigo-500/10' : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'}`}
                    >
                      {task.assigned ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      ) : canAssign ? (
                        <input type="checkbox" checked={isSelected} onChange={() => toggle(task)} className="mt-1 h-4 w-4 shrink-0 cursor-pointer" />
                      ) : (
                        <span className="mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 border-neutral-300 dark:border-neutral-600" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p dir="auto" className={`text-start text-sm leading-6 ${task.assigned ? 'text-neutral-500' : 'text-neutral-800 dark:text-neutral-200'}`}>{task.task}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                          {task.owner && <span className="chip bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"><UserRound className="h-3 w-3" /> {task.owner}</span>}
                          {task.due && <span className="chip bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"><AlarmClock className="h-3 w-3" /> {task.due}</span>}
                          {task.time && (
                            <Link to={meetingLink(task)} className="chip bg-neutral-100 text-neutral-600 hover:text-indigo-600 dark:bg-neutral-800 dark:text-neutral-300">
                              <PlayCircle className="h-3 w-3" /> <span dir="ltr">{task.time}</span>
                            </Link>
                          )}
                          {task.assigned && (
                            <a href={task.odoo_task_url || '#'} target="_blank" rel="noreferrer" className="chip bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300">
                              {tr('In Odoo')}{task.assignee_name ? ` · ${task.assignee_name}` : ''}{task.deadline ? ` · ${task.deadline}` : ''} <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                      {canAssign && !task.assigned && (
                        <button
                          onClick={() => setSending([task])}
                          className="btn-secondary !py-1 text-xs opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
                        >
                          <Send className="h-3.5 w-3.5" /> {tr('Send to Odoo')}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      {/* Selection bar */}
      {canAssign && chosen.length > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 lg:ps-60">
          <div className="flex items-center gap-3 rounded-2xl border border-neutral-200 bg-white px-4 py-2.5 shadow-2xl dark:border-neutral-700 dark:bg-neutral-900">
            <span className="text-sm font-medium">{tr(chosen.length === 1 ? '{n} task selected' : '{n} tasks selected', { n: chosen.length })}</span>
            <button onClick={() => setSelected(new Set())} className="icon-btn !p-1" title={tr('Clear selection')}><X className="h-4 w-4" /></button>
            <button onClick={() => setSending(chosen)} className="btn-primary !py-1.5 text-sm">
              <Send className="h-4 w-4" /> {tr('Send to Odoo')}
            </button>
          </div>
        </div>
      )}

      {sending && (
        <AssignModal
          tasks={sending}
          defaultOdooProjectId={defaultOdooProject(sending)}
          onClose={() => setSending(null)}
          onDone={(count) => {
            setSending(null);
            setSelected(new Set());
            addToast('success', tr('Assigned'), tr(count === 1 ? '{n} task created in Odoo.' : '{n} tasks created in Odoo.', { n: count }));
          }}
          onError={(m) => addToast('error', 'Odoo', m)}
        />
      )}
    </div>
  );
}
