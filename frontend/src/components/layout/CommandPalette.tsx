import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AudioLines, CornerDownLeft } from 'lucide-react';
import { useMeetings } from '../../hooks/useApi';
import { useI18n } from '../../i18n';
import type { NavItem } from './AppShell';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  items: NavItem[];
}

interface Entry {
  key: string;
  label: string;
  hint: string;
  icon: React.ReactNode;
  to: string;
}

/** Ctrl+K: jump to any page or meeting by typing part of its name. */
export default function CommandPalette({ open, onClose, items }: CommandPaletteProps) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { data: meetings = [] } = useMeetings();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
      setTimeout(() => input.current?.focus(), 0);
    }
  }, [open]);

  const entries = useMemo<Entry[]>(() => {
    const pages = items.map((item) => ({
      key: `page-${item.to}`, label: t(item.label), hint: t('Page'), icon: item.icon, to: item.to,
    }));
    const meetingEntries = meetings.map((m) => ({
      key: `meeting-${m.id}`, label: m.title, hint: t('Meeting'),
      icon: <AudioLines className="h-4 w-4" />, to: `/meetings/${m.id}`,
    }));
    const q = query.trim().toLowerCase();
    const all = [...pages, ...meetingEntries];
    return (q ? all.filter((e) => e.label.toLowerCase().includes(q)) : all).slice(0, 12);
  }, [items, meetings, query, t]);

  if (!open) return null;

  const go = (entry: Entry | undefined) => {
    if (!entry) return;
    navigate(entry.to);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[15vh] backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-neutral-900"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={input}
          value={query}
          dir="auto"
          onChange={(e) => { setQuery(e.target.value); setActive(0); }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, entries.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            if (e.key === 'Enter') go(entries[active]);
          }}
          placeholder={t('Type a page or meeting name...')}
          className="w-full border-b border-neutral-200 bg-transparent px-4 py-3.5 text-sm outline-none dark:border-neutral-800"
        />
        <ul className="max-h-80 overflow-y-auto p-2">
          {entries.length === 0 && <li className="px-3 py-6 text-center text-sm text-neutral-400">{t('No matches')}</li>}
          {entries.map((entry, index) => (
            <li key={entry.key}>
              <button
                onMouseEnter={() => setActive(index)}
                onClick={() => go(entry)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-start text-sm ${
                  index === active ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300' : 'text-neutral-700 dark:text-neutral-300'
                }`}
              >
                <span className="text-neutral-400">{entry.icon}</span>
                <span dir="auto" className="min-w-0 flex-1 truncate">{entry.label}</span>
                <span className="text-xs text-neutral-400">{entry.hint}</span>
                {index === active && <CornerDownLeft className="h-3.5 w-3.5 text-neutral-400" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
