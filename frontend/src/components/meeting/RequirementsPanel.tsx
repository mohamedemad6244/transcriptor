import React from 'react';
import { ClipboardCheck, RefreshCw } from 'lucide-react';
import { MeetingAnalysis } from '../../types';
import ListBlock from '../ui/ListBlock';
import TimeLinks from '../ui/TimeLinks';
import EmptyState from '../ui/EmptyState';
import { useI18n } from '../../i18n';

interface RequirementsPanelProps {
  analysis?: MeetingAnalysis | null;
  loading: boolean;
  onGenerate: () => void;
  onSeek: (seconds: number) => void;
}

const priorityStyle: Record<string, string> = {
  high: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  medium: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  low: 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300',
};
const priorityLabel: Record<string, string> = { high: 'High', medium: 'Medium', low: 'Low', unknown: 'Unknown' };

export default function RequirementsPanel({ analysis, loading, onGenerate, onSeek }: RequirementsPanelProps) {
  const { t } = useI18n();
  if (!analysis) {
    return (
      <EmptyState
        icon={<ClipboardCheck className="h-5 w-5" />}
        title={t('No requirements analysis yet')}
        description={t('Extract the requirements mentioned, what is missing, what is unclear, any conflicts, and the questions to ask before starting.')}
        action={
          <button onClick={onGenerate} disabled={loading} className="btn-primary mt-4">
            <ClipboardCheck className="h-4 w-4" /> {loading ? t('Analyzing...') : t('Analyze requirements')}
          </button>
        }
      />
    );
  }

  const requirements = analysis.requirements ?? [];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">
          {t('Requirements analysis')} <span className="font-normal text-neutral-400">({requirements.length})</span>
        </h2>
        <button onClick={onGenerate} disabled={loading} className="btn-secondary !py-1.5 text-xs">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> {loading ? t('Updating...') : t('Regenerate')}
        </button>
      </div>

      <section className="card p-4">
        <h3 className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t('Mentioned requirements')}</h3>
        {requirements.length === 0 ? (
          <p className="text-sm text-neutral-400 dark:text-neutral-500">{t('No clear requirements in this meeting')}</p>
        ) : (
          <ul className="space-y-2">
            {requirements.map((r) => (
              <li key={r.id} className="rounded-lg border border-neutral-100 p-3 text-sm dark:border-neutral-800">
                <div className="flex flex-wrap items-center gap-2">
                  <span dir="ltr" className="font-mono text-xs font-bold text-indigo-700 dark:text-indigo-400">{r.id}</span>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">{r.type}</span>
                  <span className={`chip ${priorityStyle[r.priority ?? ''] ?? 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300'}`}>
                    {t(priorityLabel[r.priority ?? 'unknown'] ?? r.priority ?? '')}
                  </span>
                  {r.clear === false && (
                    <span className="chip bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">{t('Unclear')}</span>
                  )}
                  {r.time && <TimeLinks text={`[${r.time}]`} onSeek={onSeek} />}
                </div>
                <p className="mt-1 leading-7" dir="auto" style={{ textAlign: 'start' }}>{r.text}</p>
                {r.evidence && (
                  <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400" dir="auto" style={{ textAlign: 'start' }}>
                    "{r.evidence}"
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
        <h3 className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t('Missing requirements')}</h3>
        {(analysis.missing ?? []).length === 0 ? (
          <p className="text-sm text-neutral-400 dark:text-neutral-500">{t('None')}</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {analysis.missing!.map((m, i) => (
              <li key={i} dir="auto" style={{ textAlign: 'start' }}>
                <span className="font-semibold">{m.area}:</span> {m.why}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card p-4">
        <h3 className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t('Unclear')}</h3>
        {(analysis.unclear ?? []).length === 0 ? (
          <p className="text-sm text-neutral-400 dark:text-neutral-500">{t('None')}</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {analysis.unclear!.map((u, i) => (
              <li key={i} dir="auto" style={{ textAlign: 'start' }}>
                {u.item} <span className="text-indigo-700 dark:text-indigo-400">← {u.question}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-500/30 dark:bg-red-500/10">
        <h3 className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t('Conflicts')}</h3>
        {(analysis.conflicts ?? []).length === 0 ? (
          <p className="text-sm text-neutral-400 dark:text-neutral-500">{t('None')}</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {analysis.conflicts!.map((c, i) => (
              <li key={i} dir="auto" style={{ textAlign: 'start' }}>
                {c.a} <span className="font-bold text-red-700 dark:text-red-400">≠</span> {c.b}{' '}
                {c.time && <TimeLinks text={`[${c.time}]`} onSeek={onSeek} />}
              </li>
            ))}
          </ul>
        )}
      </section>

      <ListBlock title={t('Questions to ask the client or team')} items={analysis.questions_to_ask} />
    </div>
  );
}
