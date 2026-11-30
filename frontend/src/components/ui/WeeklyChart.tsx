import React, { useState } from 'react';
import { useI18n } from '../../i18n';

interface WeeklyChartProps {
  weeks: { week: string; meetings: number; minutes: number }[];
}

/**
 * Bars of recorded minutes per week, with the meeting count on hover.
 * Plain CSS bars: one small chart does not justify a charting library.
 */
export default function WeeklyChart({ weeks }: WeeklyChartProps) {
  const { t, locale } = useI18n();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...weeks.map((w) => w.minutes));
  const label = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString(locale, { month: 'short', day: 'numeric' });
  const shown = hover !== null ? weeks[hover] : weeks[weeks.length - 1];

  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t('Recorded minutes per week')}</h3>
        {shown && (
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            {t('Week of {date}: {minutes} min · {meetings} meetings', {
              date: label(shown.week), minutes: Math.round(shown.minutes), meetings: shown.meetings,
            })}
          </span>
        )}
      </div>
      <div className="flex min-h-48 flex-1 items-end gap-1.5" dir="ltr" onMouseLeave={() => setHover(null)}>
        {weeks.map((w, i) => {
          const height = w.minutes > 0 ? Math.max(4, (w.minutes / max) * 100) : 2;
          const active = hover === i || (hover === null && i === weeks.length - 1);
          return (
            <button
              key={w.week}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              aria-label={label(w.week)}
              className="group flex h-full flex-1 flex-col justify-end"
            >
              <span
                style={{ height: `${height}%` }}
                className={`block w-full rounded-t-md transition-colors ${
                  w.minutes === 0
                    ? 'bg-neutral-200 dark:bg-neutral-800'
                    : active
                      ? 'bg-indigo-600 dark:bg-indigo-400'
                      : 'bg-indigo-300 group-hover:bg-indigo-500 dark:bg-indigo-500/50'
                }`}
              />
            </button>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-neutral-400 dark:text-neutral-500" dir="ltr">
        <span>{weeks[0] && label(weeks[0].week)}</span>
        <span>{t('This week')}</span>
      </div>
    </div>
  );
}
