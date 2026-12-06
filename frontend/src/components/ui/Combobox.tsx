import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../i18n';
import { useFloating } from './floating';

export interface ComboOption {
  value: number | string;
  label: string;
  hint?: string;
}

interface ComboboxProps {
  value: number | string | null;
  options: ComboOption[];
  onChange: (value: number | string | null) => void;
  placeholder: string;
  /** Text shown for "no choice"; when set, the list starts with a clear option. */
  emptyLabel?: string;
  compact?: boolean;
  loading?: boolean;
  className?: string;
}

const initials = (s: string) => s.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

/** Searchable dropdown for long lists (Odoo users, projects). Keyboard: type, arrows, Enter, Esc. */
export default function Combobox({ value, options, onChange, placeholder, emptyLabel, compact = false, loading = false, className = '' }: ComboboxProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const floating = useFloating(open, root, panel, () => setOpen(false), 288, 360);

  const selected = options.find((o) => o.value === value) || null;
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q) || (o.hint || '').toLowerCase().includes(q)) : options;
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => input.current?.focus(), 0);
  }, [open]);
  useEffect(() => setActive(0), [query]);

  const pick = (v: number | string | null) => { onChange(v); setOpen(false); setQuery(''); };

  return (
    <div ref={root} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex w-full items-center gap-2 rounded-xl border bg-white text-start shadow-sm transition dark:bg-neutral-900 ${
          open ? 'border-blue-400 ring-4 ring-blue-500/10' : 'border-neutral-200 hover:border-blue-300 dark:border-neutral-700'
        } ${compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2.5 text-sm'}`}
      >
        {selected ? (
          <>
            <span className={`flex shrink-0 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300 ${compact ? 'h-5 w-5 text-[9px]' : 'h-6 w-6 text-[10px]'}`}>{initials(selected.label)}</span>
            <span className="min-w-0 flex-1 truncate font-medium text-neutral-800 dark:text-neutral-100">{selected.label}</span>
          </>
        ) : (
          <span className="min-w-0 flex-1 truncate text-neutral-400">{loading ? t('Loading...') : placeholder}</span>
        )}
        <ChevronDown className={`h-4 w-4 shrink-0 text-neutral-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && createPortal(
        <div ref={panel} style={floating} className="flex flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-700 dark:bg-neutral-900">
          <div className="relative border-b border-neutral-100 dark:border-neutral-800">
            <Search className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-neutral-400" />
            <input
              ref={input}
              dir="auto"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, shown.length - 1)); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
                else if (e.key === 'Enter') { e.preventDefault(); if (shown[active]) pick(shown[active].value); }
                else if (e.key === 'Escape') setOpen(false);
              }}
              placeholder={t('Type to search ({n})', { n: options.length })}
              className="w-full bg-transparent py-2.5 pe-3 ps-9 text-sm outline-none"
            />
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {emptyLabel && !query && (
              <li>
                <button type="button" onClick={() => pick(null)}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm text-neutral-500 hover:bg-neutral-50 dark:hover:bg-neutral-800">
                  <X className="h-4 w-4" /> {emptyLabel}
                </button>
              </li>
            )}
            {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-neutral-400">{t('No matches')}</li>}
            {shown.map((o, i) => (
              <li key={o.value}>
                <button type="button" onClick={() => pick(o.value)} onMouseEnter={() => setActive(i)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-start ${i === active ? 'bg-blue-50 dark:bg-blue-500/10' : ''}`}>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-[10px] font-bold text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">{initials(o.label)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-neutral-800 dark:text-neutral-100">{o.label}</span>
                    {o.hint && <span className="block truncate text-xs text-neutral-500 dark:text-neutral-400">{o.hint}</span>}
                  </span>
                  {o.value === value && <Check className="h-4 w-4 shrink-0 text-blue-600" />}
                </button>
              </li>
            ))}
          </ul>
        </div>,
        document.body,
      )}
    </div>
  );
}
