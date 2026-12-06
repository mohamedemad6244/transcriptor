import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useFloating } from './floating';

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  /** Extra classes for the button (e.g. width). */
  className?: string;
  /** Replace the default button look entirely (e.g. a coloured chip). */
  triggerClassName?: string;
  icon?: React.ReactNode;
  title?: string;
  size?: 'sm' | 'md';
}

/** The app's dropdown: same look in every page, keyboard friendly, opens toward the free side. */
export default function Select({ value, options, onChange, className = '', triggerClassName, icon, title, size = 'md' }: SelectProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement | null>(null);
  const panel = useRef<HTMLUListElement | null>(null);
  const floating = useFloating(open, root, panel, () => setOpen(false), 160, 300);
  const current = options.find((o) => o.value === value) || options[0];

  useEffect(() => {
    if (open) setActive(Math.max(0, options.findIndex((o) => o.value === value)));
  }, [open]);

  const pick = (v: string) => { setOpen(false); if (v !== value) onChange(v); };
  const onKey = (e: React.KeyboardEvent) => {
    if (!open && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown')) { e.preventDefault(); setOpen(true); return; }
    if (!open) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, options.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(options[active].value); }
    else if (e.key === 'Escape') setOpen(false);
  };

  const look = triggerClassName ?? `rounded-xl border bg-white font-medium text-neutral-700 shadow-sm transition dark:bg-neutral-900 dark:text-neutral-200 ${
    open ? 'border-blue-400 ring-4 ring-blue-500/10' : 'border-neutral-200 hover:border-blue-300 dark:border-neutral-700'
  } ${size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2.5 text-sm'}`;

  return (
    <div ref={root} className={`relative inline-block ${className}`} onClick={(e) => e.stopPropagation()}>
      <button type="button" title={title} onClick={() => setOpen((o) => !o)} onKeyDown={onKey}
        className={`flex w-full items-center gap-2 text-start ${look}`}>
        {icon}
        <span className="min-w-0 flex-1 truncate">{current?.label}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 opacity-60 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && createPortal(
        <ul ref={panel} style={floating} className="overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-1.5 shadow-2xl dark:border-neutral-700 dark:bg-neutral-900">
          {options.map((o, i) => (
            <li key={o.value}>
              <button type="button" onClick={() => pick(o.value)} onMouseEnter={() => setActive(i)}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm ${i === active ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300' : 'text-neutral-700 dark:text-neutral-200'}`}>
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {o.value === value && <Check className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />}
              </button>
            </li>
          ))}
        </ul>,
        document.body,
      )}
    </div>
  );
}
