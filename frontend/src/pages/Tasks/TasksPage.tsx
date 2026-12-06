import { apiService } from '../../services/api';
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlarmClock, CheckCircle2, ExternalLink, KanbanSquare, PlayCircle, RefreshCw, Search, Send, UserRound, X } from 'lucide-react';
import { useDashboardTasks, useProjects } from '../../hooks/useApi';
import AssignModal from '../../components/tasks/AssignModal';
import EmptyState from '../../components/ui/EmptyState';
import ProjectBadge from '../../components/ui/ProjectBadge';
import { parseTime } from '../../utils/time';
import { useI18n } from '../../i18n';
import { DashboardTask, User } from '../../types';
import Select from '../../components/ui/Select';

interface TasksPageProps {
  user: User;
  addToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

type Status = 'open' | 'sent' | 'all';
const keyOf = (task: DashboardTask) => `${task.meeting_id}::${task.task}`;

const isArabic = (text: string) => /[؀-ۿ]/.test(text.slice(0, 40));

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

  // Odoo sync: tasks deleted there become open again; the rest get their stage and done flag.
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const sync = async (quiet = false) => {
    if (!canAssign || syncing) return;
    setSyncing(true);
    try {
      const result = await apiService.syncOdooTasks();
      setLastSync(new Date());
      await tasks.refetch();
      if (result.removed) addToast('info', tr('Synced with Odoo'), tr('{n} tasks were deleted in Odoo and are open again.', { n: result.removed }));
      else if (!quiet) addToast('success', tr('Synced with Odoo'), `${result.done}/${result.total}`);
    } catch (e: any) {
      if (!quiet) addToast('error', 'Odoo', e?.message || 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };
  useEffect(() => {
    if (!canAssign) return;
    sync(true);
    const timer = setInterval(() => sync(true), 2 * 60 * 1000);
    return () => clearInterval(timer);
  }, [canAssign]);

  const sentTasks = items.filter((x) => x.assigned);
  const doneTasks = sentTasks.filter((x) => x.odoo_closed).length;
  const progress = sentTasks.length ? Math.round((doneTasks / sentTasks.length) * 100) : 0;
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

  const [activeMeeting, setActiveMeeting] = useState<string | null>(null);
  // One entry per meeting that has tasks matching the filters; "sent/total" counts all its tasks.
  const meetingList = useMemo(() => grouped.map((g) => {
    const all = items.filter((x) => x.meeting_id === g[0].meeting_id);
    return { id: g[0].meeting_id, title: g[0].meeting_title, date: g[0].meeting_date, shown: g.length,
      total: all.length, sent: all.filter((x) => x.assigned).length };
  }), [grouped, items]);
  useEffect(() => {
    if (activeMeeting && !grouped.some((g) => g[0].meeting_id === activeMeeting)) setActiveMeeting(null);
  }, [grouped, activeMeeting]);

  const selectable = visible.filter((x) => !x.assigned && (!activeMeeting || x.meeting_id === activeMeeting));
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
          <h1 className="flex items-center gap-3 text-2xl font-bold text-neutral-900 dark:text-neutral-100">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm"><KanbanSquare className="h-5 w-5" /></span> {tr('Tasks')}
          </h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            {tr('Action items from your meetings. Pick the ones to send to Odoo.')}
          </p>
        </div>
        {canAssign ? (
          <div className="flex items-center gap-3">
            {lastSync && <span className="text-xs text-neutral-400">{tr('Last sync')}: {lastSync.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })}</span>}
            <button onClick={() => sync(false)} disabled={syncing} className="btn-primary">
              <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} /> {syncing ? tr('Syncing...') : tr('Sync with Odoo')}
            </button>
          </div>
        ) : (
          <button onClick={() => tasks.refetch()} className="btn-secondary">
            <RefreshCw className={`h-4 w-4 ${tasks.isFetching ? 'animate-spin' : ''}`} /> {tr('Refresh')}
          </button>
        )}
      </header>

      {sentTasks.length > 0 && (
        <div className="card mb-4 !rounded-2xl p-5 shadow-sm">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-semibold">{tr('Odoo progress')}</span>
            <span className="text-neutral-500 dark:text-neutral-400">
              <b className="text-emerald-600 dark:text-emerald-400">{doneTasks}</b> / {sentTasks.length} {tr('Done in Odoo')} · <b>{progress}%</b>
            </span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
            <div className="h-full rounded-full bg-emerald-500 transition-all duration-700" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-xl border border-neutral-200 bg-white p-1 text-sm shadow-sm dark:border-neutral-700 dark:bg-neutral-900">
          {(['open', 'sent', 'all'] as Status[]).map((key) => (
            <button
              key={key}
              onClick={() => { setStatus(key); setSelected(new Set()); }}
              className={`rounded-lg px-3.5 py-1.5 font-semibold transition ${status === key ? 'bg-blue-600 text-white shadow-sm' : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'}`}
            >
              {tr({ open: 'Open', sent: 'In Odoo', all: 'All' }[key])} <span className="opacity-60">{counts[key]}</span>
            </button>
          ))}
        </div>
        {projects.length > 0 && (
          <Select value={projectFilter} onChange={setProjectFilter} options={[
            { value: '', label: tr('All projects') }, ...projects.map((p) => ({ value: String(p.id), label: p.name })), { value: 'none', label: tr('No project') },
          ]} />
        )}
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-neutral-400" />
          <input dir="auto" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr('Search tasks, owners or meetings')} className="input !rounded-xl !py-2.5 !ps-9 shadow-sm" />
        </div>
        {canAssign && selectable.length > 0 && (
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm font-medium shadow-sm dark:border-neutral-700 dark:bg-neutral-900">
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

      <div className="grid items-start gap-4 lg:grid-cols-[300px_1fr]">
        {/* Meetings: pick one to see only its tasks */}
        <aside className="card !rounded-2xl p-2 shadow-sm lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
          <button onClick={() => setActiveMeeting(null)}
            className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold ${!activeMeeting ? 'bg-blue-600 text-white shadow-sm' : 'hover:bg-neutral-100 dark:hover:bg-neutral-800'}`}>
            {tr('All meetings')} <span className="opacity-70">{visible.length}</span>
          </button>
          <div className="my-2 border-t border-neutral-100 dark:border-neutral-800" />
          {meetingList.map((m) => (
            <button key={m.id} onClick={() => setActiveMeeting(m.id)}
              className={`mb-1 block w-full rounded-xl px-3 py-2.5 text-start transition ${activeMeeting === m.id ? 'bg-blue-50 ring-1 ring-blue-200 dark:bg-blue-500/10 dark:ring-blue-500/30' : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/50'}`}>
              <span className="flex items-center justify-between gap-2">
                <span dir="auto" className={`truncate text-sm font-semibold ${activeMeeting === m.id ? 'text-blue-700 dark:text-blue-300' : ''}`}>{m.title}</span>
                <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-bold text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">{m.shown}</span>
              </span>
              <span className="mt-1.5 flex items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                {m.date && <span>{new Date(m.date + 'Z').toLocaleDateString(locale, { month: 'short', day: 'numeric' })}</span>}
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
                  <span className="block h-full rounded-full bg-blue-600" style={{ width: `${m.total ? Math.round((m.sent / m.total) * 100) : 0}%` }} />
                </span>
                <span>{m.sent}/{m.total}</span>
              </span>
            </button>
          ))}
        </aside>

      <div className="min-w-0 space-y-4">
        {grouped.filter((g) => !activeMeeting || g[0].meeting_id === activeMeeting).map((group) => {
          const first = group[0];
          const project = projects.find((p) => p.id === first.project_id);
          return (
            <section key={first.meeting_id} className="card overflow-hidden !rounded-2xl shadow-sm">
              <div className="flex flex-wrap items-center gap-2 border-b border-neutral-100 bg-neutral-50/60 px-5 py-3 dark:border-neutral-800 dark:bg-neutral-800/30">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-xs font-bold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">{group.length}</span>
                <Link to={`/meetings/${first.meeting_id}?tab=summary`} dir="auto" className="min-w-0 flex-1 truncate text-start text-[15px] font-semibold text-neutral-800 hover:text-blue-600 dark:text-neutral-200">
                  {first.meeting_title}
                </Link>
                <ProjectBadge project={project} />
                {first.meeting_date && (
                  <span className="text-xs text-neutral-400">{new Date(first.meeting_date + 'Z').toLocaleDateString(locale, { month: 'short', day: 'numeric' })}</span>
                )}
              </div>
              <ul className="space-y-3 p-4">
                {group.map((task) => {
                  const isSelected = selected.has(keyOf(task));
                  return (
                    <li
                      key={keyOf(task)}
                      dir={isArabic(task.task) ? 'rtl' : 'ltr'}
                      className={`group grid grid-cols-[1.25rem_1fr_auto] items-center gap-x-4 rounded-2xl border px-5 py-5 shadow-sm transition hover:border-blue-300 hover:shadow-md ${isSelected ? 'border-blue-300 bg-blue-50 dark:border-blue-500/40 dark:bg-blue-500/10' : 'border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900'}`}
                    >
                      {task.assigned ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      ) : canAssign ? (
                        <input type="checkbox" checked={isSelected} onChange={() => toggle(task)} className="h-5 w-5 shrink-0 cursor-pointer accent-blue-600" />
                      ) : (
                        <span className="h-5 w-5 shrink-0 rounded-full border-2 border-neutral-300 dark:border-neutral-600" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className={`text-start text-base font-semibold leading-8 ${task.assigned ? 'text-neutral-500' : 'text-neutral-800 dark:text-neutral-200'}`}>{task.task}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                          {task.owner && <span className="chip bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"><UserRound className="h-3 w-3" /> {task.owner}</span>}
                          {task.due && <span className="chip bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"><AlarmClock className="h-3 w-3" /> {task.due}</span>}
                          {task.time && (
                            <Link to={meetingLink(task)} className="chip bg-neutral-100 text-neutral-600 hover:text-blue-600 dark:bg-neutral-800 dark:text-neutral-300">
                              <PlayCircle className="h-3 w-3" /> <span dir="ltr">{task.time}</span>
                            </Link>
                          )}
                          {task.assigned && (
                            <a href={task.odoo_task_url || '#'} target="_blank" rel="noreferrer" className={`chip ${task.odoo_closed ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200' : 'bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-500/10 dark:text-sky-300'}`}>
                              {task.odoo_closed ? tr('Done in Odoo') : task.odoo_stage || tr('In Odoo')}{task.assignee_name ? ` · ${task.assignee_name}` : ''}{task.deadline ? ` · ${task.deadline}` : ''} <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                      {canAssign && !task.assigned ? (
                        <button onClick={() => setSending([task])} className="btn-primary !px-5 !py-2.5">
                          <Send className="h-4 w-4 rtl:-scale-x-100" /> {tr('Send to Odoo')}
                        </button>
                      ) : <span />}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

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
