import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Link2, PenLine, UserRound, X } from 'lucide-react';
import { useOdooUsers } from '../../hooks/useApi';
import { useFloating } from '../ui/floating';
import { useI18n } from '../../i18n';

interface OwnerPickerProps {
  owner?: string | null;
  odooUserId?: number | null;
  /** id is set when the person was picked from Odoo; null for a typed name or a cleared owner. */
  onChange: (owner: string, odooUserId: number | null) => void;
  disabled?: boolean;
}

/** Owner of an action item: pick an Odoo user, or type any name. */
export default function OwnerPicker({ owner, odooUserId, onChange, disabled }: OwnerPickerProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const root = useRef<HTMLDivElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const floating = useFloating(open, root, panel, () => setOpen(false), 300, 340);
  const users = useOdooUsers(open);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = users.data || [];
    return (q ? all.filter((u) => u.name.toLowerCase().includes(q) || u.login.toLowerCase().includes(q)) : all).slice(0, 40);
  }, [users.data, query]);

  const pick = (name: string, id: number | null) => { onChange(name, id); setOpen(false); setQuery(''); };
  const typed = query.trim();

  return (
    <div ref={root} className="inline-block">
      <button type="button" disabled={disabled} onClick={() => setOpen((o) => !o)}
        className={`inline-flex max-w-48 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition ${
          owner
            ? 'border-sky-200 bg-sky-50 text-sky-700 hover:border-sky-400 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300'
            : 'border-dashed border-amber-300 bg-amber-50 text-amber-700 hover:border-amber-500 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300'
        }`}>
        {odooUserId ? <Link2 className="h-3.5 w-3.5 shrink-0" /> : <UserRound className="h-3.5 w-3.5 shrink-0" />}
        <span dir="auto" className="truncate">{owner || t('Unassigned')}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
      </button>

      {open && createPortal(
        <div ref={panel} style={floating} className="flex flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-700 dark:bg-neutral-900">
          <input autoFocus dir="auto" value={query} onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && typed) { e.preventDefault(); pick(typed, null); }
              if (e.key === 'Escape') setOpen(false);
            }}
            placeholder={t('Search Odoo or type a name')}
            className="border-b border-neutral-100 bg-transparent px-4 py-3 text-sm outline-none dark:border-neutral-800" />
          <ul className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {typed && (
              <li>
                <button type="button" onClick={() => pick(typed, null)}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm hover:bg-blue-50 dark:hover:bg-blue-500/10">
                  <PenLine className="h-4 w-4 text-blue-600" /> {t('Use "{name}"', { name: typed })}
                </button>
              </li>
            )}
            {owner && !typed && (
              <li>
                <button type="button" onClick={() => pick('', null)}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm text-neutral-500 hover:bg-neutral-50 dark:hover:bg-neutral-800">
                  <X className="h-4 w-4" /> {t('Remove owner')}
                </button>
              </li>
            )}
            <li className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-neutral-400">Odoo</li>
            {users.isLoading && <li className="px-3 py-2 text-sm text-neutral-400">{t('Loading people...')}</li>}
            {users.error && <li className="px-3 py-2 text-sm text-neutral-400">{t('Connect Odoo in Settings first.')}</li>}
            {matches.map((u) => (
              <li key={u.id}>
                <button type="button" onClick={() => pick(u.name, u.id)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-start hover:bg-neutral-50 dark:hover:bg-neutral-800">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-[10px] font-bold text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                    {u.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{u.name}</span>
                    <span className="block truncate text-xs text-neutral-500">{u.login}</span>
                  </span>
                  {u.id === odooUserId && <Check className="h-4 w-4 text-blue-600" />}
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
