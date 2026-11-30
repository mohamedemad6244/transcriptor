import React from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import { MeetingSummary } from '../../types';
import ListBlock from '../ui/ListBlock';
import TimeLinks from '../ui/TimeLinks';
import EmptyState from '../ui/EmptyState';
import { useI18n } from '../../i18n';

interface SummaryPanelProps {
  summary?: MeetingSummary | null;
  loading: boolean;
  onGenerate: () => void;
  onSeek: (seconds: number) => void;
}

export default function SummaryPanel({ summary, loading, onGenerate, onSeek }: SummaryPanelProps) {
  const { t } = useI18n();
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

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t('Summary')}</h2>
        <button onClick={onGenerate} disabled={loading} className="btn-secondary !py-1.5 text-xs">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> {loading ? t('Updating...') : t('Regenerate')}
        </button>
      </div>

      <section className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm leading-8 text-neutral-800 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-neutral-200" dir="auto" style={{ textAlign: 'start' }}>
        {summary.summary}
      </section>

      <ListBlock title={t('Decisions')} items={summary.decisions} />

      <section className="card p-4">
        <h3 className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t('Action items')}</h3>
        {(summary.action_items ?? []).length === 0 ? (
          <p className="text-sm text-neutral-400 dark:text-neutral-500">{t('None')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="text-xs text-neutral-500 dark:text-neutral-400">
                <tr>
                  <th className="p-2 text-start font-medium">{t('Task')}</th>
                  <th className="p-2 text-start font-medium">{t('Owner')}</th>
                  <th className="p-2 text-start font-medium">{t('Due')}</th>
                  <th className="p-2 text-start font-medium">{t('At')}</th>
                </tr>
              </thead>
              <tbody>
                {summary.action_items!.map((a, i) => (
                  <tr key={i} className="border-t border-neutral-100 dark:border-neutral-800">
                    <td className="p-2" dir="auto" style={{ textAlign: 'start' }}>{a.task}</td>
                    <td className="p-2">{a.owner || <span className="text-amber-600 dark:text-amber-400">{t('Unassigned')}</span>}</td>
                    <td className="p-2">{a.due || <span className="text-amber-600 dark:text-amber-400">{t('No date')}</span>}</td>
                    <td className="p-2">{a.time ? <TimeLinks text={`[${a.time}]`} onSeek={onSeek} /> : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ListBlock title={t('Risks')} items={summary.risks} tone="warning" />
      <ListBlock title={t('Open questions')} items={summary.open_questions} />
      <ListBlock title={t('Next steps')} items={summary.next_steps} />
    </div>
  );
}
