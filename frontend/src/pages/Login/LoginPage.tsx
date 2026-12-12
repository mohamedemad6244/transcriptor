import PageArtwork from '../../components/ui/PageArtwork';
import React, { useState } from 'react';
import { Loader2, LogIn } from 'lucide-react';
import { authStore, apiService } from '../../services/api';
import { LoginResponse } from '../../types';
import { useI18n } from '../../i18n';

interface LoginPageProps {
  onLogin: (session: LoginResponse) => void;
}

function ForgotPassword({ initialUsername, workspace }: { initialUsername: string; workspace: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');

  if (!open) {
    return (
      <p className="mt-4 text-center text-xs">
        <button onClick={() => { setName(initialUsername); setOpen(true); }} className="text-blue-600 hover:underline dark:text-blue-400">
          {t('Forgot your password?')}
        </button>
      </p>
    );
  }
  if (state === 'sent') {
    return (
      <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-center text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
        {t('Request sent. An admin will give you a new temporary password.')}
      </p>
    );
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        setState('busy');
        try { await apiService.requestPasswordReset(name.trim(), workspace.trim()); } finally { setState('sent'); }
      }}
      className="card mt-4 space-y-3 p-4"
    >
      <p className="text-xs text-neutral-500">{t('Type your username. Your admin will see the request and send you a new temporary password.')}</p>
      <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" className="input" placeholder={t('Username')} />
      <div className="flex gap-2">
        <button type="submit" disabled={state === 'busy' || !name.trim()} className="btn-primary flex-1">{t('Ask for a new password')}</button>
        <button type="button" onClick={() => setOpen(false)} className="btn-secondary">{t('Cancel')}</button>
      </div>
    </form>
  );
}

export default function LoginPage({ onLogin }: LoginPageProps) {
  const { t } = useI18n();
  const [workspace, setWorkspace] = useState(() => localStorage.getItem('ms-workspace') || '');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace.trim() || !username.trim() || !password) return;
    setBusy(true);
    setError('');
    try {
      const session = await apiService.login(username.trim(), password, workspace.trim());
      localStorage.setItem('ms-workspace', workspace.trim());
      authStore.set(session.token);
      onLogin(session);
    } catch (err: any) {
      setError(err?.message || t('Something went wrong'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8 dark:bg-neutral-950">
      <div className="w-full max-w-sm">
        <div className="auth-art"><PageArtwork variant="signIn" /></div>
        <div className="mb-8 flex flex-col items-center">
          <h1 className="mb-4"><img src="/brand/lockup-horizontal.svg" alt="MeetScribe" className="h-10 dark:hidden" /><img src="/brand/lockup-horizontal-night.svg" alt="MeetScribe" className="hidden h-10 dark:block" /></h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{t('Sign in to your workspace')}</p>
        </div>

        <form onSubmit={submit} className="card p-5 sm:p-6">
          <label className="label" htmlFor="login-workspace">{t('Workspace')}</label>
          <input
            id="login-workspace"
            value={workspace}
            onChange={(e) => setWorkspace(e.target.value)}
            autoFocus={!workspace}
            autoComplete="organization"
            dir="auto"
            placeholder={t('Workspace ID, e.g. mts-001, or its name')}
            className="input mb-4"
          />

          <label className="label">{t('Username')}</label>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoFocus={!!workspace}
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

          <button type="submit" disabled={busy || !workspace.trim() || !username.trim() || !password} className="btn-primary w-full">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />} {t('Sign in')}
          </button>
        </form>
        <ForgotPassword initialUsername={username} workspace={workspace} />
      </div>
    </div>
  );
}
