import React from 'react';
import { ArrowUpRight } from 'lucide-react';

type Tone = 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky' | 'violet';

const tones: Record<Tone, string> = {
  indigo: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300',
  emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  amber: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
  rose: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
  sky: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300',
  violet: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
};

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  icon: React.ReactNode;
  tone?: Tone;
  hint?: React.ReactNode;
  onClick?: () => void;
}

/** One headline number: label on top, big value, a short hint; clickable cards show an arrow. */
export default function StatCard({ label, value, icon, tone = 'indigo', hint, onClick }: StatCardProps) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      className={`card group flex w-full flex-col !rounded-2xl p-5 text-start shadow-sm ${onClick ? 'transition hover:border-blue-300 hover:shadow-md' : ''}`}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-neutral-500 dark:text-neutral-400">{label}</span>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tones[tone]}`}>{icon}</span>
      </span>
      <span className="mt-3 flex items-end justify-between gap-2">
        <span className="text-3xl font-bold tracking-tight text-neutral-900 tabular-nums dark:text-neutral-100">{value}</span>
        {onClick && <ArrowUpRight className="h-4 w-4 text-neutral-300 transition group-hover:text-blue-600 rtl:-scale-x-100" />}
      </span>
      <span className="mt-1 block min-h-4 text-xs text-neutral-500 dark:text-neutral-400">{hint}</span>
    </Tag>
  );
}
