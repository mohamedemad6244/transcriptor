import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useFloating } from './floating';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  /** Extra classes for the wrapper (e.g. width). */
  className?: string;
  /** Replace the default button look entirely (e.g. a coloured chip). */
  triggerClassName?: string;
  icon?: React.ReactNode;
  title?: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
  /** Shown when the value matches no option. */
  placeholder?: string;
  /** Name for screen readers when there is no visible label tied to it. */
  ariaLabel?: string;
  id?: string;
  /** Show a search box; on by default for lists longer than 8. */
  searchable?: boolean;
}

const ARABIC = /[؀-ۿ]/;

/** The app's dropdown: same look in every page, keyboard friendly, opens toward the free side. */
export default function Select({
  value, options, onChange, className = '', triggerClassName, icon, title, size = 'md',
  disabled = false, placeholder, ariaLabel, id, searchable,
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [query, setQuery] = useState('');
  const root = useRef<HTMLDivElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const search = useRef<HTMLInputElement | null>(null);
  const listId = useRef(`select-${Math.random().toString(36).slice(2, 9)}`).current;
  const floating = useFloating(open, root, panel as React.RefObject<HTMLElement>, () => setOpen(false), 160, 320);
  const current = options.find((o) => o.value === value);
  const withSearch = searchable ?? options.length > 8;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);

  useEffect(() => {
    if (!open) { setQuery(''); return; }
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    if (withSearch) setTimeout(() => search.current?.focus(), 0);
  }, [open]);
  useEffect(() => { if (query) setActive(shown.findIndex((o) => !o.disabled)); }, [query]);
  useEffect(() => {
    if (open) panel.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const close = () => { setOpen(false); trigger.current?.focus(); };
  const pick = (o?: SelectOption) => {
    if (!o || o.disabled) return;
    close();
    if (o.value !== value) onChange(o.value);
  };
  const step = (dir: 1 | -1) => setActive((a) => {
    let i = a;
    for (let n = 0; n < shown.length; n++) {
      i = Math.min(Math.max(i + dir, 0), shown.length - 1);
      if (!shown[i]?.disabled) return i;
    }
    return a;
  });
  const onKey = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setOpen(true); return; }
    if (!open) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); step(-1); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(shown.length - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(shown[active]); }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); close(); }
    else if (!withSearch && e.key.length === 1) {
      // type a letter to jump to the next option starting with it
      const k = e.key.toLowerCase();
      const from = shown.findIndex((o, i) => i > active && !o.disabled && o.label.toLowerCase().startsWith(k));
      const at = from >= 0 ? from : shown.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(k));
      if (at >= 0) setActive(at);
    }
  };

  const look = triggerClassName ?? `rounded-xl border bg-white font-medium text-neutral-700 shadow-sm transition dark:bg-neutral-900 dark:text-neutral-200 ${
    open ? 'border-blue-400 ring-4 ring-blue-500/10' : 'border-neutral-200 hover:border-blue-300 dark:border-neutral-700'
  } ${size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2.5 text-sm'} ${disabled ? 'cursor-not-allowed opacity-55 hover:border-neutral-200' : ''}`;
  const label = current?.label ?? placeholder ?? options[0]?.label ?? '';

  return (
    <div ref={root} className={`relative inline-block ${className}`} onClick={(e) => e.stopPropagation()}>
      <button ref={trigger} id={id} type="button" title={title} disabled={disabled} onClick={() => setOpen((o) => !o)} onKeyDown={onKey}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined} aria-label={ariaLabel}
        className={`flex w-full items-center gap-2 text-start ${look}`}>
        {icon}
        <span dir={ARABIC.test(label) ? 'rtl' : undefined}
          className={`min-w-0 flex-1 truncate ${current ? '' : 'text-neutral-400 dark:text-neutral-500'}`}>{label}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 opacity-60 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && createPortal(
        <div ref={panel} style={{ ...floating, maxHeight: Math.min(Number(floating.maxHeight) || 340, 340) }} onKeyDown={onKey}
          className="flex flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-700 dark:bg-neutral-900">
          {withSearch && (
            <div className="flex items-center gap-2 border-b border-neutral-100 px-3 dark:border-neutral-800">
              <Search className="h-4 w-4 shrink-0 text-neutral-400" />
              <input ref={search} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="…"
                aria-label="Search" className="h-10 w-full bg-transparent text-sm outline-none" />
            </div>
          )}
          <ul id={listId} role="listbox" className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {shown.map((o, i) => (
              <li key={o.value} role="option" aria-selected={o.value === value} aria-disabled={o.disabled || undefined}>
                <button type="button" tabIndex={-1} data-index={i} disabled={o.disabled} onClick={() => pick(o)} onMouseEnter={() => !o.disabled && setActive(i)}
                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm ${
                    o.disabled ? 'cursor-default text-neutral-400 dark:text-neutral-500'
                      : i === active ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300' : 'text-neutral-700 dark:text-neutral-200'}`}>
                  <span dir={ARABIC.test(o.label) ? 'rtl' : undefined} className="min-w-0 flex-1 truncate">{o.label}</span>
                  {o.value === value && <Check className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />}
                </button>
              </li>
            ))}
            {!shown.length && <li className="px-3 py-2 text-sm text-neutral-400">—</li>}
          </ul>
        </div>,
        document.body,
      )}
    </div>
  );
}
