import React from 'react';
import TimeLinks from './TimeLinks';
import { useI18n } from '../../i18n';

type Tone = 'default' | 'warning' | 'danger' | 'success';

interface ListBlockProps {
  title: string;
  items?: string[];
  tone?: Tone;
  onSeek?: (seconds: number) => void;
  emptyText?: string;
}

// One colour per section, used only as accents: the dot, the count, each item's side stripe
// and its number. The card itself stays white so long Arabic text reads cleanly.
const tones: Record<Tone, { dot: string; count: string; item: string; num: string }> = {
  default: {
    dot: 'bg-blue-500',
    count: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
    item: 'border-s-blue-400 bg-blue-50/40 dark:bg-blue-500/5',
    num: 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300',
  },
  warning: {
    dot: 'bg-amber-500',
    count: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
    item: 'border-s-amber-400 bg-amber-50/50 dark:bg-amber-500/5',
    num: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  },
  danger: {
    dot: 'bg-red-500',
    count: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300',
    item: 'border-s-red-400 bg-red-50/40 dark:bg-red-500/5',
    num: 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300',
  },
  success: {
    dot: 'bg-emerald-500',
    count: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    item: 'border-s-emerald-400 bg-emerald-50/40 dark:bg-emerald-500/5',
    num: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
};

export default function ListBlock({ title, items = [], tone = 'default', onSeek, emptyText }: ListBlockProps) {
  const { t } = useI18n();
  const c = tones[tone];
  return (
    <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-300">
        <span className={`h-2.5 w-2.5 rounded-full ${c.dot}`} />
        {title}
        {items.length > 0 && <span className={`rounded-full px-2 py-0.5 text-xs font-bold normal-case ${c.count}`}>{items.length}</span>}
      </h3>
      {items.length === 0 ? (
        <p className="text-sm text-neutral-400 dark:text-neutral-500">{emptyText ?? t('None')}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item, i) => (
            <li key={i} dir="auto"
              className={`flex items-start gap-3 rounded-xl border-s-4 px-4 py-3 text-start text-[15px] leading-7 text-neutral-800 dark:text-neutral-200 ${c.item}`}>
              <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${c.num}`}>{i + 1}</span>
              <span className="min-w-0 flex-1">{onSeek ? <TimeLinks text={item} onSeek={onSeek} /> : item}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
