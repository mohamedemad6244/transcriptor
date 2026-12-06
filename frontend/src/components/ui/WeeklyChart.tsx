import React, { useState } from 'react';
import { useI18n } from '../../i18n';

interface WeeklyChartProps {
  weeks: { week: string; meetings: number; minutes: number }[];
}

/**
 * Recorded minutes per week: slim bars on a fixed-height plot with light gridlines,
 * a label under every bar and the value shown for the hovered (or latest) week.
 * Plain CSS: one small chart does not justify a charting library.
 */
export default function WeeklyChart({ weeks }: WeeklyChartProps) {
  const { t, locale } = useI18n();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...weeks.map((w) => w.minutes));
  const total = weeks.reduce((sum, w) => sum + w.minutes, 0);
  const meetings = weeks.reduce((sum, w) => sum + w.meetings, 0);
  const label = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString(locale, { month: 'short', day: 'numeric' });
  const shownIndex = hover ?? weeks.length - 1;
  const shown = weeks[shownIndex];

  return (
    <div className="flex h-full flex-col">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">{t('Recorded minutes per week')}</h3>
          <p className="mt-0.5 text-sm text-neutral-500 dark:text-neutral-400">
            {t('{minutes} min in {meetings} meetings, last {weeks} weeks', { minutes: Math.round(total), meetings, weeks: weeks.length })}
          </p>
        </div>
        {shown && (
          <div className="rounded-xl border border-neutral-200 px-3 py-2 text-end dark:border-neutral-700">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">{t('Week of {date}', { date: label(shown.week) })}</p>
            <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              {Math.round(shown.minutes)} {t('min')} · {shown.meetings} {t('meetings')}
            </p>
          </div>
        )}
      </div>

      <div className="relative h-36" dir="ltr" onMouseLeave={() => setHover(null)}>
        {/* gridlines */}
        {[0, 0.5, 1].map((f) => (
          <div key={f} className="absolute inset-x-0 border-t border-dashed border-neutral-200 dark:border-neutral-800" style={{ bottom: `${f * 100}%` }}>
            <span className="absolute -top-2.5 start-0 bg-white pe-1 text-[10px] text-neutral-400 dark:bg-neutral-900">{Math.round(max * f)}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex items-end gap-2 ps-8">
          {weeks.map((w, i) => {
            const height = w.minutes > 0 ? Math.max(3, (w.minutes / max) * 100) : 0;
            const active = i === shownIndex;
            return (
              <button key={w.week} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} aria-label={label(w.week)}
                className="group flex h-full flex-1 flex-col items-center justify-end">
                <span
                  style={{ height: `${height}%` }}
                  className={`block w-full max-w-9 rounded-t-md transition-colors ${active ? 'bg-blue-600' : 'bg-blue-200 group-hover:bg-blue-400 dark:bg-blue-500/30'}`}
                />
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex gap-2 ps-8 text-center text-[10px] text-neutral-400 dark:text-neutral-500" dir="ltr">
        {weeks.map((w, i) => (
          <span key={w.week} className={`flex-1 truncate ${i === shownIndex ? 'font-semibold text-neutral-700 dark:text-neutral-200' : ''}`}>
            {i === weeks.length - 1 ? t('This week') : i % 2 === 0 ? label(w.week) : ''}
          </span>
        ))}
      </div>
    </div>
  );
}
