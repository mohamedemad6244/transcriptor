import React, { useState } from 'react';
import { KeyRound, Loader2, RefreshCw } from 'lucide-react';
import Modal from '../ui/Modal';
import { apiService } from '../../services/api';
import { useResetPassword, useUpdateUser } from '../../hooks/useApi';
import { useI18n } from '../../i18n';
import { CreatedUser, User } from '../../types';

interface PasswordModalProps {
  user: User;
  isMe: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
  /** A temporary password was generated: show the invite message. */
  onTemporary: (user: CreatedUser) => void;
}

/**
 * Password from the users list.
 * - My own row: current password + new password (like "My account").
 * - Someone else: set a new password for them, or generate a temporary one they must change.
 */
export default function PasswordModal({ user, isMe, onClose, onDone, onTemporary }: PasswordModalProps) {
  const { t } = useI18n();
  const update = useUpdateUser();
  const reset = useResetPassword();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const check = () => {
    if (next.length < 6) return t('The new password needs at least 6 characters.');
    if (next !== repeat) return t('The two new passwords are not the same.');
    return '';
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = check();
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      if (isMe) {
        await apiService.changePassword(current, next);
      } else {
        await update.mutateAsync({ id: user.id, body: { password: next } });
      }
      onDone(t('Password changed'));
      onClose();
    } catch (err: any) {
      setError(err?.message || t('Something went wrong'));
    } finally {
      setBusy(false);
    }
  };

  const generate = () => {
    if (!confirm(t('Give {name} a new temporary password? The current password stops working.', { name: user.display_name }))) return;
    reset.mutate(user.id, {
      onSuccess: (created) => { onClose(); onTemporary(created); },
      onError: (err) => setError((err as Error).message),
    });
  };

  return (
    <Modal title={isMe ? t('Change my password') : t('Password for {name}', { name: user.display_name })} onClose={onClose} width="max-w-md">
      <form onSubmit={submit} autoComplete="off" className="space-y-3">
        {isMe && (
          <div>
            <label className="label">{t('Current password')}</label>
            <input type="password" name="pw-current" autoComplete="current-password" autoFocus value={current}
              onChange={(e) => setCurrent(e.target.value)} className="input" />
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">{t('New password')}</label>
            <input type="password" name="pw-new" autoComplete="new-password" autoFocus={!isMe} value={next}
              onChange={(e) => setNext(e.target.value)} className="input" />
          </div>
          <div>
            <label className="label">{t('Repeat the new password')}</label>
            <input type="password" name="pw-repeat" autoComplete="new-password" value={repeat}
              onChange={(e) => setRepeat(e.target.value)} className="input" />
          </div>
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
        <button type="submit" disabled={busy || !next || (isMe && !current)} className="btn-primary w-full">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} {isMe ? t('Change password') : t('Set this password')}
        </button>
      </form>

      {!isMe && (
        <div className="mt-5 border-t border-neutral-100 pt-4 dark:border-neutral-800">
          <p className="mb-2 text-xs text-neutral-500">{t('Or let the system make a temporary password that they must change at their next sign-in:')}</p>
          <button onClick={generate} disabled={reset.isPending} className="btn-secondary w-full">
            {reset.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} {t('Generate a temporary password')}
          </button>
        </div>
      )}
    </Modal>
  );
}
