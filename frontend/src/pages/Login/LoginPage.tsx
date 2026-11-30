import React, { useState } from 'react';
import { AudioLines, Loader2, LogIn } from 'lucide-react';
import { authStore, apiService } from '../../services/api';
import { LoginResponse } from '../../types';
import { useI18n } from '../../i18n';

interface LoginPageProps {
  onLogin: (session: LoginResponse) => void;
}

export default function LoginPage({ onLogin }: LoginPageProps) {
  const { t } = useI18n();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    setBusy(true);
    setError('');
    try {
      const session = await apiService.login(username.trim(), password);
      authStore.set(session.token);
      onLogin(session);
    } catch (err: any) {
      setError(err?.message || t('Something went wrong'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-50 px-4 dark:bg-neutral-950">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center">
          <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/25">
            <AudioLines className="h-6 w-6" />
          </span>
          <h1 className="text-xl font-semibold text-neutral-900 dark:text-neutral-100">MeetScribe</h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{t('Sign in to your workspace')}</p>
        </div>

        <form onSubmit={submit} className="card p-6">
          <label className="label">{t('Username')}</label>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoFocus
            autoComplete="username"
            className="input mb-4"
          />

          <label className="label">{t('Password')}</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            className="input mb-4"
          />

          {error && (
            <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
              {error}
            </p>
          )}

          <button type="submit" disabled={busy || !username.trim() || !password} className="btn-primary w-full">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />} {t('Sign in')}
          </button>
        </form>
        <p className="mt-4 text-center text-xs text-neutral-400">{t('Forgot your password? Ask an admin to reset it from the Users page.')}</p>
      </div>
    </div>
  );
}
