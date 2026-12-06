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
        <h2 className="flex items-center gap-2.5 text-base font-semibold">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm"><ClipboardCheck className="h-4 w-4" /></span>
          {t('Requirements analysis')} <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">{requirements.length}</span>
        </h2>
        <button onClick={onGenerate} disabled={loading} className="btn-secondary">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> {loading ? t('Updating...') : t('Regenerate')}
        </button>
      </div>

      <section className="card p-5">
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">{t('Mentioned requirements')}</h3>
        {requirements.length === 0 ? (
          <p className="text-sm text-neutral-400 dark:text-neutral-500">{t('No clear requirements in this meeting')}</p>
        ) : (
          <ul className="space-y-3">
            {requirements.map((r) => (
              <li key={r.id} className={`rounded-xl border border-s-4 border-neutral-200 bg-white p-4 shadow-sm transition hover:shadow-md dark:border-neutral-700 dark:bg-neutral-900 ${r.clear === false ? 'border-s-amber-400' : 'border-s-blue-500'}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span dir="ltr" className="rounded-md bg-blue-600 px-2 py-0.5 font-mono text-xs font-bold text-white">{r.id}</span>
                  {r.type && <span className="chip bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">{t(r.type)}</span>}
                  <span className={`chip ${priorityStyle[r.priority ?? ''] ?? 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300'}`}>
                    {t(priorityLabel[r.priority ?? 'unknown'] ?? r.priority ?? '')}
                  </span>
                  {r.clear === false && (
                    <span className="chip bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">{t('Unclear')}</span>
                  )}
                  {r.time && <TimeLinks text={`[${r.time}]`} onSeek={onSeek} />}
                </div>
                <p className="mt-2 text-[15px] font-medium leading-7" dir="auto" style={{ textAlign: 'start' }}>{r.text}</p>
                {r.evidence && (
                  <p className="mt-2 rounded-lg border-s-2 border-neutral-300 bg-neutral-50 px-3 py-1.5 text-sm italic text-neutral-600 dark:border-neutral-600 dark:bg-neutral-800/60 dark:text-neutral-400" dir="auto" style={{ textAlign: 'start' }}>
                    “{r.evidence}”
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-500/30 dark:bg-amber-500/10">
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

      <section className="card p-5">
        <h3 className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t('Unclear')}</h3>
        {(analysis.unclear ?? []).length === 0 ? (
          <p className="text-sm text-neutral-400 dark:text-neutral-500">{t('None')}</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {analysis.unclear!.map((u, i) => (
              <li key={i} dir="auto" style={{ textAlign: 'start' }}>
                {u.item} <span className="text-blue-700 dark:text-blue-400">← {u.question}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-red-200 bg-red-50 p-5 dark:border-red-500/30 dark:bg-red-500/10">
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
