import React, { useState } from 'react';
import { CalendarDays, CheckCircle2, CircleDot, ExternalLink, RefreshCw, Send, Sparkles } from 'lucide-react';
import { ActionItem, Assignment, DashboardTask, MeetingSummary } from '../../types';
import ReviewSections from './ReviewSections';
import ListBlock from '../ui/ListBlock';
import TimeLinks from '../ui/TimeLinks';
import EmptyState from '../ui/EmptyState';
import OwnerPicker from './OwnerPicker';
import { useI18n } from '../../i18n';

interface SummaryPanelProps {
  summary?: MeetingSummary | null;
  loading: boolean;
  onGenerate: () => void;
  onSeek: (seconds: number) => void;
  /** Tasks already sent to Odoo (to show their state instead of the send button). */
  assignments?: Assignment[];
  /** Admins and managers can edit owners/dates and send to Odoo. */
  canAssign?: boolean;
  onUpdateItem?: (index: number, body: { owner?: string; odoo_user_id?: number | null; clear_odoo_user?: boolean; due?: string }) => Promise<void>;
  onSend?: (task: ActionItem) => void;
}

const isoDay = (value?: string | null) => (value && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : '');

function DueCell({ due, disabled, onChange }: { due?: string | null; disabled?: boolean; onChange: (v: string) => void }) {
  const { t } = useI18n();
  const iso = isoDay(due);
  return (
    <div className="flex flex-col items-start gap-1">
      <label className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium ${
        due ? 'border-neutral-200 bg-white text-neutral-700 hover:border-blue-300 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200'
            : 'border-dashed border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300'
      } ${disabled ? 'pointer-events-none opacity-60' : ''}`}>
        <CalendarDays className="h-3.5 w-3.5 shrink-0" />
        <span dir="auto">{iso || (due ? t('Pick a date') : t('No date'))}</span>
        <input type="date" value={iso} disabled={disabled} onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0" aria-label={t('Due')} />
      </label>
      {/* what was said in the meeting, when it is not a real date */}
      {due && !iso && <span dir="auto" className="max-w-44 truncate text-xs text-neutral-500">“{due}”</span>}
    </div>
  );
}

export default function SummaryPanel({ summary, loading, onGenerate, onSeek, assignments = [], canAssign = false, onUpdateItem, onSend }: SummaryPanelProps) {
  const { t } = useI18n();
  const [saving, setSaving] = useState<number | null>(null);

  if (!summary) {
    return (
      <EmptyState
        icon={<Sparkles className="h-5 w-5" />}
        title={t('No summary yet')}
        description={t('Generate an executive summary with decisions, action items with owners and due dates, risks, and open questions.')}
        action={
          <button onClick={onGenerate} disabled={loading} className="btn-primary mt-4">
            <Sparkles className="h-4 w-4" /> {loading ? t('Summarizing...') : t('Summarize this meeting')}
          </button>
        }
      />
    );
  }

  const items = summary.action_items ?? [];
  const sent = new Map(assignments.map((a) => [a.task, a]));
  const today = new Date().toISOString().slice(0, 10);
  const sentHere = items.filter((a) => sent.has(a.task));
  const doneHere = sentHere.filter((a) => sent.get(a.task)?.odoo_closed).length;
  const rtl = items.filter((a) => /[؀-ۿ]/.test(a.task || '')).length * 2 >= items.length;
  const update = async (i: number, body: Parameters<NonNullable<SummaryPanelProps['onUpdateItem']>>[1]) => {
    if (!onUpdateItem) return;
    setSaving(i);
    try { await onUpdateItem(i, body); } finally { setSaving(null); }
  };

  return (
    <div className="space-y-4">
      <section className="card p-5"><div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="workspace-kicker mb-2 flex items-center gap-2 text-[var(--workspace-link)]"><Sparkles size={15} /> {t('Summary')}</p>
          <h2 className="panel-heading">{t('Discussion brief')}</h2>
        </div>
        <button onClick={onGenerate} disabled={loading} className="btn-secondary">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> {loading ? t('Updating...') : t('Regenerate')}
        </button>
      </div>

      <p className="mt-4 border-s-3 border-blue-600 ps-4 text-[15px] leading-8 text-neutral-800 dark:text-neutral-200" dir="auto" style={{ textAlign: 'start' }}>
        {summary.summary}
      </p></section>

      <ReviewSections label="Summary" sections={[
        { name: 'Decisions', count: summary.decisions?.length ?? 0 },
        { name: 'Action items', count: items.length },
        { name: 'Risks', count: summary.risks?.length ?? 0 },
        { name: 'Open questions', count: summary.open_questions?.length ?? 0 },
        { name: 'Next steps', count: summary.next_steps?.length ?? 0 },
      ]}>{(section, start, end) => {
        if (section !== 'Action items') {
          const entries = ({
            'Decisions': summary.decisions, 'Risks': summary.risks,
            'Open questions': summary.open_questions, 'Next steps': summary.next_steps,
          }[section]) ?? [];
          return <ListBlock title={t(section)} items={entries.slice(start, end)} total={entries.length}
            tone={section === 'Risks' || section === 'Open questions' ? 'warning' : 'success'} onSeek={onSeek} />;
        }
        return (
          <section className="card !rounded-2xl p-5 shadow-sm">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-300">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />{t('Action items')}
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold normal-case text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">{items.length}</span>
              {canAssign && items.length > 0 && <span className="ms-auto text-xs font-normal normal-case text-neutral-400">{t('Click an owner or date to change it')}</span>}
            </h3>
            {sentHere.length > 0 && (
              <div className="mb-4 rounded-xl border border-neutral-100 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-800/40">
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <span className="font-medium">{t('Progress in Odoo')}</span>
                  <span className="text-neutral-500 dark:text-neutral-400">
                    {t('{done} of {sent} done · {open} not sent yet', { done: doneHere, sent: sentHere.length, open: items.length - sentHere.length })}
                  </span>
                </div>
                <div className="flex h-2.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-700">
                  <div className="h-full bg-emerald-500" style={{ width: `${(doneHere / items.length) * 100}%` }} />
                  <div className="h-full bg-sky-400" style={{ width: `${((sentHere.length - doneHere) / items.length) * 100}%` }} />
                </div>
              </div>
            )}
            {items.length === 0 ? (
              <p className="text-sm text-neutral-400 dark:text-neutral-500">{t('None')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table dir={rtl ? 'rtl' : 'ltr'} className="w-full text-start text-sm">
                  <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500 dark:bg-neutral-800/50 dark:text-neutral-400">
                    <tr>
                      <th className="w-8 p-3 text-start font-medium">#</th>
                      <th className="p-3 text-start font-medium">{t('Task')}</th>
                      <th className="w-48 p-3 text-start font-medium">{t('Owner')}</th>
                      <th className="w-48 p-3 text-start font-medium">{t('Due')}</th>
                      <th className="w-20 p-3 text-start font-medium">{t('At')}</th>
                      {canAssign && <th className="w-48 p-3 text-start font-medium">Odoo</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {items.slice(start, end).map((a, offset) => {
                      const i = start + offset;
                      const record = sent.get(a.task);
                      const busy = saving === i;
                      return (
                        <tr key={i} className={`border-t border-neutral-100 align-middle transition hover:bg-blue-50/40 dark:border-neutral-800 dark:hover:bg-blue-500/5 ${busy ? 'opacity-60' : ''}`}>
                          <td className="px-3 py-4 text-xs font-bold text-neutral-400">{i + 1}</td>
                          <td className="px-3 py-4 text-[15px] font-medium leading-7" style={{ textAlign: 'start' }}>{a.task}</td>
                          <td className="px-3 py-4 whitespace-nowrap">
                            {canAssign ? (
                              <OwnerPicker owner={a.owner} odooUserId={a.odoo_user_id} disabled={busy}
                                onChange={(name, id) => update(i, id ? { owner: name, odoo_user_id: id } : { owner: name, clear_odoo_user: true })} />
                            ) : (
                              <span className={`chip !px-3 !py-1.5 !text-sm ${a.owner ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'}`}>{a.owner || t('Unassigned')}</span>
                            )}
                          </td>
                          <td className="px-3 py-4 whitespace-nowrap">
                            {canAssign ? (
                              <DueCell due={a.due} disabled={busy} onChange={(v) => update(i, { due: v })} />
                            ) : (
                              <span className="chip !px-3 !py-1.5 !text-sm bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">{a.due || t('No date')}</span>
                            )}
                          </td>
                          <td className="px-3 py-4">{a.time ? <span className="text-sm [&_button]:!px-2.5 [&_button]:!py-1 [&_button]:!text-sm"><TimeLinks text={`[${a.time}]`} onSeek={onSeek} /></span> : '-'}</td>
                          {canAssign && (
                            <td className="px-3 py-4 whitespace-nowrap">
                              {record ? (
                                <div className="flex flex-col items-start gap-1">
                                  <a href={record.odoo_task_url} target="_blank" rel="noreferrer"
                                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ${
                                      record.odoo_closed
                                        ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200'
                                        : 'bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-500/10 dark:text-sky-300'
                                    }`}>
                                    {record.odoo_closed ? <CheckCircle2 className="h-4 w-4" /> : <CircleDot className="h-4 w-4" />}
                                    {record.odoo_closed ? t('Done') : record.odoo_stage || t('In Odoo')}
                                    <ExternalLink className="h-3.5 w-3.5 opacity-70" />
                                  </a>
                                  <span className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                                    {record.deadline && (
                                      <span className={`inline-flex items-center gap-1 ${!record.odoo_closed && record.deadline < today ? 'font-semibold text-red-600 dark:text-red-400' : ''}`}>
                                        <CalendarDays className="h-3 w-3" /> {record.deadline}
                                      </span>
                                    )}
                                    {record.assignee_name && <span dir="auto" className="max-w-28 truncate">· {record.assignee_name}</span>}
                                  </span>
                                </div>
                              ) : (
                                <button onClick={() => onSend?.(a)} disabled={busy} className="btn-primary !px-3.5 !py-1.5 text-sm">
                                  <Send className="h-4 w-4 rtl:-scale-x-100" /> {t('Send to Odoo')}
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      }}</ReviewSections>
    </div>
  );
}

export type { DashboardTask };
