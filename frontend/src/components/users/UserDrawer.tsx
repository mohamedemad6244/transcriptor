import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, ExternalLink, FileAudio, ListTodo, Loader2, LogIn, Send, UserRound, X } from 'lucide-react';
import { useUserHistory } from '../../hooks/useApi';
import StatusBadge from '../meeting/StatusBadge';
import { formatTime, parseTime } from '../../utils/time';
import { useI18n } from '../../i18n';
import { User } from '../../types';

interface UserDrawerProps {
  user: User;
  onClose: () => void;
  actions?: React.ReactNode;
  statusChip: React.ReactNode;
}

type Tab = 'meetings' | 'tasks' | 'assigned';

/** Side panel with a user's details, meetings and tasks. */
export default function UserDrawer({ user, onClose, actions, statusChip }: UserDrawerProps) {
  const { t, locale } = useI18n();
  const history = useUserHistory(user.id);
  const [tab, setTab] = useState<Tab>('meetings');
  const fmt = (iso?: string | null) => (iso ? new Date(iso + (iso.endsWith('Z') ? '' : 'Z')).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) : t('Never'));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const data = history.data;
  const stats = data?.stats;
  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: 'meetings', label: t('Meetings'), count: stats?.meetings },
    { key: 'tasks', label: t('Tasks from their meetings'), count: stats?.action_items },
    { key: 'assigned', label: t('Assigned to them in Odoo'), count: stats?.assigned_to_them },
  ];

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-neutral-900/40 backdrop-blur-sm" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-2xl flex-col overflow-hidden bg-white shadow-2xl dark:bg-neutral-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-neutral-100 p-5 dark:border-neutral-800">
          <div className="flex items-start gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-lg font-semibold text-white">
              {(user.display_name || user.username).slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-lg font-semibold">{user.display_name}</h2>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                <span dir="ltr">@{user.username}</span>
                {statusChip}
                {user.odoo_user_id ? <span>Odoo: {user.odoo_user_name}</span> : null}
              </p>
            </div>
            <button onClick={onClose} className="icon-btn" aria-label={t('Close')}><X className="h-5 w-5" /></button>
          </div>
          {user.status_reason && <p className="mt-3 rounded-lg bg-neutral-50 px-3 py-2 text-xs text-neutral-600 dark:bg-neutral-800/50 dark:text-neutral-300">{t('Reason')}: {user.status_reason}</p>}
          <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div><dt className="text-neutral-400">{t('Member since')}</dt><dd className="mt-0.5 font-medium">{new Date(user.created_at + 'Z').toLocaleDateString(locale)}</dd></div>
            <div><dt className="flex items-center gap-1 text-neutral-400"><LogIn className="h-3 w-3" /> {t('Last sign-in')}</dt><dd className="mt-0.5 font-medium">{fmt(user.last_login_at)}</dd></div>
            <div><dt className="text-neutral-400">{t('Meetings')}</dt><dd className="mt-0.5 font-medium">{stats ? `${stats.meetings} · ${Math.round(stats.minutes)} ${t('min')}` : '-'}</dd></div>
            <div><dt className="text-neutral-400">{t('Tasks sent to Odoo')}</dt><dd className="mt-0.5 font-medium">{stats ? `${stats.sent_to_odoo} / ${stats.action_items}` : '-'}</dd></div>
          </dl>
          {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
        </div>

        {/* Tabs */}
        <nav className="flex gap-1 border-b border-neutral-100 px-3 dark:border-neutral-800">
          {tabs.map((item) => (
            <button key={item.key} onClick={() => setTab(item.key)}
              className={`whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium ${tab === item.key
                ? 'border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300'
                : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:text-neutral-400'}`}>
              {item.label} {item.count !== undefined && <span className="ms-1 rounded-full bg-neutral-100 px-1.5 text-xs dark:bg-neutral-800">{item.count}</span>}
            </button>
          ))}
        </nav>

        <div className="flex-1 overflow-y-auto p-4">
          {history.isLoading && <div className="flex justify-center py-12 text-neutral-400"><Loader2 className="h-5 w-5 animate-spin" /></div>}
          {history.error && <p className="text-sm text-red-600">{(history.error as Error).message}</p>}

          {data && tab === 'meetings' && (
            data.meetings.length === 0 ? <p className="py-10 text-center text-sm text-neutral-400">{t('No meetings yet')}</p> : (
              <ul className="space-y-2">
                {data.meetings.map((m) => (
                  <li key={m.id}>
                    <Link to={`/meetings/${m.id}`} onClick={onClose}
                      className="flex items-center gap-3 rounded-xl border border-neutral-100 p-3 hover:border-indigo-200 hover:bg-indigo-50/40 dark:border-neutral-800 dark:hover:bg-indigo-500/5">
                      <span className="section-icon bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300"><FileAudio className="h-4 w-4" /></span>
                      <span className="min-w-0 flex-1">
                        <span dir="auto" className="block truncate text-start text-sm font-medium">{m.title}</span>
                        <span className="text-xs text-neutral-400">
                          {new Date(m.created_at + 'Z').toLocaleDateString(locale, { dateStyle: 'medium' })}
                          {m.duration ? ` · ${formatTime(m.duration)}` : ''}
                          {m.action_items ? ` · ${m.open_action_items}/${m.action_items} ${t('open tasks')}` : ''}
                        </span>
                      </span>
                      <StatusBadge meeting={m} />
                    </Link>
                  </li>
                ))}
              </ul>
            )
          )}

          {data && tab !== 'meetings' && (() => {
            const list = tab === 'tasks' ? data.tasks : data.assigned_to_them;
            if (list.length === 0) {
              return <p className="py-10 text-center text-sm text-neutral-400">
                {tab === 'assigned' && !user.odoo_user_id ? t('Link this user to an Odoo user to see tasks assigned to them.') : t('No tasks')}
              </p>;
            }
            return (
              <ul className="space-y-2">
                {list.map((task, i) => (
                  <li key={i} className="rounded-xl border border-neutral-100 p-3 text-sm dark:border-neutral-800">
                    <div className="flex items-start gap-2">
                      {task.assigned || tab === 'assigned'
                        ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        : <ListTodo className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />}
                      <span dir="auto" className="min-w-0 flex-1 text-start">{task.task}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 ps-6 text-xs">
                      <Link to={`/meetings/${task.meeting_id}?tab=summary${task.time ? `&t=${parseTime(task.time)}` : ''}`} onClick={onClose}
                        className="chip bg-neutral-100 text-neutral-600 hover:text-indigo-600 dark:bg-neutral-800 dark:text-neutral-300">
                        <FileAudio className="h-3 w-3" /> <span dir="auto">{task.meeting_title}</span>
                      </Link>
                      {task.owner && <span className="chip bg-neutral-100 dark:bg-neutral-800"><UserRound className="h-3 w-3" /> {task.owner}</span>}
                      {(task.deadline || task.due) && <span className="chip bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"><Clock className="h-3 w-3" /> {task.deadline || task.due}</span>}
                      {task.assigned_by && <span className="chip bg-neutral-100 dark:bg-neutral-800"><Send className="h-3 w-3" /> {task.assigned_by}</span>}
                      {task.odoo_task_url && (
                        <a href={task.odoo_task_url} target="_blank" rel="noreferrer" className="chip bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                          Odoo{task.assignee_name ? ` · ${task.assignee_name}` : ''} <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            );
          })()}
        </div>
      </aside>
    </div>
  );
}
