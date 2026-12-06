import React from 'react';
import { CircleCheck, CircleHelp, ListChecks, TriangleAlert } from 'lucide-react';
import TimeLinks from './TimeLinks';
import { useI18n } from '../../i18n';

type Tone = 'default' | 'warning' | 'danger' | 'success';

interface ListBlockProps {
  title: string;
  items?: string[];
  total?: number;
  tone?: Tone;
  onSeek?: (seconds: number) => void;
  emptyText?: string;
}

const tones: Record<Tone, string> = {
  default: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
  warning: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  danger: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  success: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
};

export default function ListBlock({ title, items = [], total = items.length, tone = 'default', onSeek, emptyText }: ListBlockProps) {
  const { t } = useI18n();
  const Icon = { default: ListChecks, warning: CircleHelp, danger: TriangleAlert, success: CircleCheck }[tone];
  return (
    <section className="card p-[22px]">
      <h3 className="mb-3 flex items-center gap-2 text-[17px] font-bold">
        <span className={`section-icon ${tones[tone]}`}><Icon size={18} /></span>{title}
        {!!total && <span className="ms-auto text-xs tabular-nums text-[var(--workspace-muted)]">{total}</span>}
      </h3>
      {items.length === 0 ? (
        <p className="text-sm text-neutral-400 dark:text-neutral-500">{emptyText ?? t('None')}</p>
      ) : (
        <ul className="divide-y divide-[var(--workspace-line)]">
          {items.map((item, i) => (
            <li key={i} dir="auto"
              className="py-3 text-start text-sm leading-7 text-neutral-800 dark:text-neutral-200">
              <span className="min-w-0 flex-1">{onSeek ? <TimeLinks text={item} onSeek={onSeek} /> : item}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
