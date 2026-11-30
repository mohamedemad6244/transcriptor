import React, { useState } from 'react';
import { KeyRound, Link2, Loader2, ShieldCheck } from 'lucide-react';
import Modal from '../ui/Modal';
import { apiService } from '../../services/api';
import { useI18n } from '../../i18n';
import { User } from '../../types';

interface AccountModalProps {
  user: User;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/** "My account": who I am, and change my password. Available to every user. */
export default function AccountModal({ user, onClose, onSaved }: AccountModalProps) {
  const { t } = useI18n();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (next.length < 6) return setError(t('The new password needs at least 6 characters.'));
    if (next !== repeat) return setError(t('The two new passwords are not the same.'));
    setBusy(true);
    try {
      await apiService.changePassword(current, next);
      onSaved(t('Password changed'));
      onClose();
    } catch (err: any) {
      setError(err?.message || t('Something went wrong'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t('My account')} onClose={onClose} width="max-w-md">
      <div className="mb-5 flex items-center gap-3 rounded-xl bg-neutral-50 p-3 dark:bg-neutral-800/50">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-base font-semibold text-white">
          {(user.display_name || user.username).slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{user.display_name}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-neutral-500">
            <span dir="ltr">@{user.username}</span>
            <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3 w-3" /> {t({ admin: 'Admin', manager: 'Manager', member: 'Member' }[user.role] || user.role)}</span>
            {user.odoo_user_id ? <span className="inline-flex items-center gap-1"><Link2 className="h-3 w-3" /> Odoo: {user.odoo_user_name}</span> : null}
          </p>
        </div>
      </div>

      <form onSubmit={submit} className="space-y-3" autoComplete="off">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><KeyRound className="h-4 w-4 text-indigo-600" /> {t('Change password')}</h3>
        <div>
          <label className="label">{t('Current password')}</label>
          <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" className="input" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">{t('New password')}</label>
            <input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" className="input" />
          </div>
          <div>
            <label className="label">{t('Repeat the new password')}</label>
            <input type="password" value={repeat} onChange={(e) => setRepeat(e.target.value)} autoComplete="new-password" className="input" />
          </div>
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
        <button type="submit" disabled={busy || !current || !next} className="btn-primary w-full">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} {t('Change password')}
        </button>
      </form>
    </Modal>
  );
}
