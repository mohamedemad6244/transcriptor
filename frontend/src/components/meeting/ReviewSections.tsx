import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '../../i18n';

interface Props {
  label: string;
  sections: { name: string; count: number }[];
  children: (section: string, start: number, end: number) => React.ReactNode;
}

const pageSize = 5;

export default function ReviewSections({ label, sections, children }: Props) {
  const { t } = useI18n();
  const [selection, setSelection] = useState('');
  const [page, setPage] = useState(0);
  const active = sections.find(section => section.name === selection)
    ?? sections.find(section => section.count > 0) ?? sections[0];
  const lastPage = Math.max(0, Math.ceil(active.count / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const start = currentPage * pageSize;
  const end = Math.min(start + pageSize, active.count);

  return <div className="min-w-0 space-y-3">
    <div role="group" aria-label={t(label)} className="flex flex-wrap gap-1 rounded-xl border border-[var(--workspace-line)] bg-[var(--workspace-soft)] p-1.5">
      {sections.map(({ name, count }) => <button key={name} type="button" aria-pressed={active.name === name}
        onClick={() => { setSelection(name); setPage(0); }}
        className="inline-flex min-h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-[var(--workspace-muted)] transition-colors hover:bg-blue-500/10 aria-pressed:bg-blue-600 aria-pressed:text-white">
        {t(name)}<span className="rounded-md bg-current/10 px-1.5 text-xs tabular-nums">{count}</span>
      </button>)}
    </div>
    {lastPage > 0 && <div className="flex items-center justify-between gap-2 px-1">
      <span role="status" className="text-xs font-semibold tabular-nums text-[var(--workspace-muted)]">
        {t('{start}–{end} of {total}', { start: start + 1, end, total: active.count })}
      </span>
      <div className="flex gap-1">
        <button className="btn-secondary !p-2" aria-label={t('Previous')} disabled={!currentPage} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={16} className="rtl:rotate-180" /></button>
        <button className="btn-secondary !p-2" aria-label={t('Next')} disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}><ChevronRight size={16} className="rtl:rotate-180" /></button>
      </div>
    </div>}
    {children(active.name, start, end)}
  </div>;
}
