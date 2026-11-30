import React from 'react';
import TimeLinks from './TimeLinks';
import { useI18n } from '../../i18n';

interface ListBlockProps {
  title: string;
  items?: string[];
  tone?: 'default' | 'warning' | 'danger';
  onSeek?: (seconds: number) => void;
  emptyText?: string;
}

const tones = {
  default: 'border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900',
  warning: 'border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10',
  danger: 'border-red-200 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10',
};

export default function ListBlock({ title, items = [], tone = 'default', onSeek, emptyText }: ListBlockProps) {
  const { t } = useI18n();
  return (
    <section className={`rounded-xl border p-4 ${tones[tone]}`}>
      <h3 className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-neutral-400 dark:text-neutral-500">{emptyText ?? t('None')}</p>
      ) : (
        <ul className="list-disc space-y-1 ps-5 text-sm leading-7 text-neutral-800 dark:text-neutral-200">
          {items.map((item, i) => (
            <li key={i} dir="auto" className="text-start">{onSeek ? <TimeLinks text={item} onSeek={onSeek} /> : item}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
