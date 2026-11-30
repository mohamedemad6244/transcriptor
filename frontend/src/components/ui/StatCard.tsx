import React from 'react';

type Tone = 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky' | 'violet';

const tones: Record<Tone, string> = {
  indigo: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300',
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

/** One headline number with an icon, used on the Overview page. */
export default function StatCard({ label, value, icon, tone = 'indigo', hint, onClick }: StatCardProps) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      className={`card flex w-full items-start gap-3 p-4 text-start ${onClick ? 'transition-shadow hover:shadow-md' : ''}`}
    >
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-neutral-500 dark:text-neutral-400">{label}</span>
        <span className="mt-0.5 block text-2xl font-semibold tracking-tight text-neutral-900 tabular-nums dark:text-neutral-100">
          {value}
        </span>
        {hint && <span className="mt-0.5 block text-xs text-neutral-400 dark:text-neutral-500">{hint}</span>}
      </span>
    </Tag>
  );
}
