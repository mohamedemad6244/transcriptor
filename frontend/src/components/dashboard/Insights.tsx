import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, FileQuestion, FolderX, HelpCircle, Sparkles, Trophy, UserX, CalendarX, Swords } from 'lucide-react';
import { OverviewInsights } from '../../types';
import { useI18n } from '../../i18n';

function Bar({ value, total, tone }: { value: number; total: number; tone: string }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <div className="h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function Row({ icon, label, value, tone, onClick }: { icon: React.ReactNode; label: string; value: number; tone: string; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start ${onClick ? 'hover:bg-neutral-50 dark:hover:bg-neutral-800/50' : ''}`}>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${value ? tone : 'bg-neutral-100 text-neutral-400 dark:bg-neutral-800'}`}>{icon}</span>
      <span className="min-w-0 flex-1 text-sm text-neutral-700 dark:text-neutral-300">{label}</span>
      <span className={`text-lg font-bold tabular-nums ${value ? 'text-neutral-900 dark:text-neutral-100' : 'text-neutral-300 dark:text-neutral-600'}`}>{value}</span>
    </Tag>
  );
}

/** Three small cards: what needs attention, how tasks are moving, and who/what takes the time. */
export default function Insights({ data }: { data: OverviewInsights }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const card = 'card flex flex-col !rounded-2xl p-5 shadow-sm';
  const title = 'mb-3 flex items-center gap-2 text-base font-semibold text-neutral-900 dark:text-neutral-100';
  const maxOwner = Math.max(1, ...data.top_owners.map((o) => o.tasks));
  const donePct = data.sent_to_odoo ? Math.round((data.done_in_odoo / data.sent_to_odoo) * 100) : 0;

  return (
    <section className="grid gap-4 lg:grid-cols-3">
      {/* Needs attention */}
      <div className={card}>
        <h3 className={title}><AlertTriangle className="h-4 w-4 text-amber-500" /> {t('Needs attention')}</h3>
        <div className="-mx-1 space-y-0.5">
          <Row icon={<HelpCircle className="h-4 w-4" />} label={t('Unclear or missing requirements')} value={data.unclear} tone="bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300" />
          <Row icon={<Swords className="h-4 w-4" />} label={t('Conflicts between what was said')} value={data.conflicts} tone="bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300" />
          <Row icon={<AlertTriangle className="h-4 w-4" />} label={t('Risks raised')} value={data.risks} tone="bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300" />
          <Row icon={<Sparkles className="h-4 w-4" />} label={t('Meetings without a summary')} value={data.no_summary} tone="bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300" onClick={() => navigate('/meetings')} />
          <Row icon={<FileQuestion className="h-4 w-4" />} label={t('Meetings without requirements analysis')} value={data.no_analysis} tone="bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300" onClick={() => navigate('/meetings')} />
          <Row icon={<FolderX className="h-4 w-4" />} label={t('Meetings without a project')} value={data.no_project} tone="bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300" onClick={() => navigate('/meetings?project=none')} />
        </div>
      </div>

      {/* Task health */}
      <div className={card}>
        <h3 className={title}><CheckCircle2 className="h-4 w-4 text-emerald-500" /> {t('Task health')}</h3>
        <div className="rounded-xl bg-neutral-50 p-4 dark:bg-neutral-800/40">
          <div className="mb-2 flex items-end justify-between">
            <span className="text-sm text-neutral-600 dark:text-neutral-300">{t('Done in Odoo')}</span>
            <span className="text-2xl font-bold tabular-nums">{donePct}%</span>
          </div>
          <Bar value={data.done_in_odoo} total={data.sent_to_odoo} tone="bg-emerald-500" />
          <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            {t('{done} of {sent} sent tasks · {all} action items in total', { done: data.done_in_odoo, sent: data.sent_to_odoo, all: data.action_items })}
          </p>
        </div>
        <div className="-mx-1 mt-3 space-y-0.5">
          <Row icon={<UserX className="h-4 w-4" />} label={t('Tasks without an owner')} value={data.tasks_no_owner} tone="bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300" onClick={() => navigate('/tasks')} />
          <Row icon={<CalendarX className="h-4 w-4" />} label={t('Tasks without a due date')} value={data.tasks_no_due} tone="bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300" onClick={() => navigate('/tasks')} />
        </div>
      </div>

      {/* People and time */}
      <div className={card}>
        <h3 className={title}><Trophy className="h-4 w-4 text-blue-500" /> {t('Who owns the work')}</h3>
        {data.top_owners.length === 0 ? (
          <p className="py-4 text-sm text-neutral-400">{t('No owners named in the meetings yet.')}</p>
        ) : (
          <ul className="space-y-3">
            {data.top_owners.map((o) => (
              <li key={o.name}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span dir="auto" className="flex items-center gap-2 font-medium">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white dark:bg-blue-500/30">{o.name.slice(0, 1).toUpperCase()}</span>
                    {o.name}
                  </span>
                  <span className="tabular-nums text-neutral-500">{o.tasks}</span>
                </div>
                <Bar value={o.tasks} total={maxOwner} tone="bg-blue-600" />
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto grid grid-cols-2 gap-2 border-t border-neutral-100 pt-4 dark:border-neutral-800">
          <div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">{t('Average meeting')}</p>
            <p className="text-lg font-bold tabular-nums">{data.avg_minutes} {t('min')}</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">{t('Busiest project')}</p>
            <p dir="auto" className="truncate text-lg font-bold">{data.top_project ? data.top_project.name : '–'}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
