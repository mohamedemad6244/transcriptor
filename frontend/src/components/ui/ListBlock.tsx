import React from 'react';
import TimeLinks from './TimeLinks';

interface ListBlockProps {
  title: string;
  items?: string[];
  tone?: 'default' | 'warning' | 'danger';
  onSeek?: (seconds: number) => void;
  emptyText?: string;
}

const tones = {
  default: 'border-slate-200 bg-white',
  warning: 'border-amber-200 bg-amber-50',
  danger: 'border-red-200 bg-red-50',
};

export default function ListBlock({ title, items = [], tone = 'default', onSeek, emptyText = 'لا يوجد' }: ListBlockProps) {
  return (
    <section className={`rounded-xl border p-4 ${tones[tone]}`}>
      <h3 className="mb-2 text-sm font-bold text-slate-700">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-slate-400">{emptyText}</p>
      ) : (
        <ul className="list-disc space-y-1 ps-5 text-sm leading-7 text-slate-800">
          {items.map((item, i) => (
            <li key={i}>{onSeek ? <TimeLinks text={item} onSeek={onSeek} /> : item}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
