import React, { useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useOdooUsers } from '../../hooks/useApi';
import { useI18n } from '../../i18n';

interface OdooUserPickerProps {
  value: number | null;
  onChange: (id: number | null, name: string) => void;
  compact?: boolean;
}

/** Choose the Odoo user that is the same person (searchable; Odoo must be connected). */
export default function OdooUserPicker({ value, onChange, compact = false }: OdooUserPickerProps) {
  const { t } = useI18n();
  const users = useOdooUsers(true);
  const [filter, setFilter] = useState('');

  const options = useMemo(() => {
    const all = users.data || [];
    const q = filter.trim().toLowerCase();
    return q ? all.filter((u) => u.id === value || u.name.toLowerCase().includes(q) || u.login.toLowerCase().includes(q)) : all;
  }, [users.data, filter, value]);

  if (users.isLoading) {
    return <span className="inline-flex items-center gap-1.5 text-xs text-neutral-400"><Loader2 className="h-3.5 w-3.5 animate-spin" /> {t('Loading people...')}</span>;
  }
  if (users.error) {
    return <span className="text-xs text-neutral-400">{t('Connect Odoo in Settings first.')}</span>;
  }

  const select = (
    <select
      value={value ?? ''}
      onChange={(e) => {
        const id = e.target.value ? Number(e.target.value) : null;
        onChange(id, (users.data || []).find((u) => u.id === id)?.name || '');
      }}
      className={compact
        ? 'max-w-48 rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-neutral-700 dark:bg-neutral-900'
        : 'input'}
      title={t('Odoo user')}
    >
      <option value="">{compact ? t('Odoo: not linked') : t('Not linked')}</option>
      {options.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.login})</option>)}
    </select>
  );

  if (compact) return select;
  return (
    <div className="space-y-2">
      <input dir="auto" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t('Search {n} Odoo users', { n: users.data?.length ?? 0 })} className="input !py-1.5 text-sm" />
      {select}
    </div>
  );
}
