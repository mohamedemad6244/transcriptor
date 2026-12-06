import PageArtwork from '../../components/ui/PageArtwork';
import React, { useState } from 'react';
import { KeyRound, Loader2, LogOut } from 'lucide-react';
import { apiService } from '../../services/api';
import { useI18n } from '../../i18n';
import { User } from '../../types';

interface ChangePasswordPageProps {
  user: User;
  onChanged: (user: User) => void;
  onLogout: () => void;
}

/** First login with a temporary password: the user must choose their own before using the app. */
export default function ChangePasswordPage({ user, onChanged, onLogout }: ChangePasswordPageProps) {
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
      onChanged(await apiService.changePassword(current, next));
    } catch (err: any) {
      setError(err?.message || t('Something went wrong'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8 dark:bg-neutral-950">
      <div className="w-full max-w-sm">
        <div className="auth-art"><PageArtwork variant="password" /></div>
        <div className="mb-8 flex flex-col items-center text-center">
          <img src="/brand/mark.svg" alt="MeetScribe" className="mb-4 h-12 w-12" />
          <h1 className="text-xl font-semibold">{t('Welcome, {name}', { name: user.display_name || user.username })}</h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{t('You signed in with a temporary password. Choose your own to continue.')}</p>
        </div>
        <form onSubmit={submit} className="card space-y-4 p-5 sm:p-6">
          <div>
            <label className="label">{t('Temporary password')}</label>
            <input type="password" autoFocus value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" className="input" />
          </div>
          <div>
            <label className="label">{t('New password')}</label>
            <input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" className="input" />
          </div>
          <div>
            <label className="label">{t('Repeat the new password')}</label>
            <input type="password" value={repeat} onChange={(e) => setRepeat(e.target.value)} autoComplete="new-password" className="input" />
          </div>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
          <button type="submit" disabled={busy || !current || !next} className="btn-primary w-full justify-center">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} {t('Save my password')}
          </button>
          <button type="button" onClick={onLogout} className="flex w-full items-center justify-center gap-1.5 text-xs text-neutral-500 hover:text-neutral-800">
            <LogOut className="h-3.5 w-3.5" /> {t('Sign out')}
          </button>
        </form>
      </div>
    </div>
  );
}
