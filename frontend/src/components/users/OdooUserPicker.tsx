import React from 'react';
import { Loader2 } from 'lucide-react';
import { useOdooUsers } from '../../hooks/useApi';
import Combobox from '../ui/Combobox';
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

  if (users.isLoading) {
    return <span className="inline-flex items-center gap-1.5 text-xs text-neutral-400"><Loader2 className="h-3.5 w-3.5 animate-spin" /> {t('Loading people...')}</span>;
  }
  if (users.error) {
    return <span className="text-xs text-neutral-400">{t('Connect Odoo in Settings first.')}</span>;
  }
  return (
    <Combobox
      compact={compact}
      className={compact ? 'w-56' : ''}
      value={value}
      options={(users.data || []).map((u) => ({ value: u.id, label: u.name, hint: u.login }))}
      onChange={(id) => onChange(id as number | null, (users.data || []).find((u) => u.id === id)?.name || '')}
      placeholder={compact ? t('Odoo: not linked') : t('Not linked')}
      emptyLabel={t('Not linked')}
    />
  );
}
