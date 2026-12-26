import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { DEMO } from '../api/client.js';
import { usePrefs } from '../app/prefs.jsx';
import { useSession } from '../app/session.jsx';
import { Button, H1, Input, Notice } from '../ui/index.jsx';
import PublicFrame from './PublicFrame.jsx';

export default function SignIn() {
  const { t } = usePrefs();
  const { status, expired, signIn } = useSession();
  const { state } = useLocation();
  const [error, setError] = useState('');
  const [bad, setBad] = useState({});
  const [busy, setBusy] = useState(false);
  if (status === 'in') return <Navigate to={state?.from ?? '/today'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    const wrong = { username: !f.username.trim(), password: !f.password };
    setBad(wrong);
    setError('');
    if (wrong.username || wrong.password) return e.currentTarget.elements[wrong.username ? 'username' : 'password'].focus();
    setBusy(true);
    try {
      await signIn({ username: f.username.trim(), password: f.password, workspace: f.workspace.trim() });
    } catch (err) {
      setError(err.status === 401 ? t('wrongSignIn') : err.status === 0 ? t('offline') : err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicFrame>
      <div>
        <H1>{t('welcomeBack')}</H1>
        <p className="text-muted">{t('signInText')}</p>
      </div>
      {expired && !error && <Notice>{t('sessionEnded')}</Notice>}
      {error && <Notice kind="danger">{error}</Notice>}
      {DEMO && <Notice kind="neutral">{t('demoSignIn')}</Notice>}
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <Input
          size="lg"
          name="username"
          label={t('username')}
          autoComplete="username"
          autoCapitalize="none"
          dir="ltr"
          error={bad.username && t('needUsername')}
        />
        <Input
          size="lg"
          name="password"
          type="password"
          label={t('password')}
          autoComplete="current-password"
          dir="ltr"
          error={bad.password && t('needPassword')}
        />
        <Input size="lg" name="workspace" label={t('workspace')} optional help={t('workspaceHelp')} />
        <Button type="submit" kind="main" size="lg" busy={busy}>
          {t('signIn')}
        </Button>
      </form>
      <Button kind="quiet" to="/forgot-password" className="self-center">
        {t('forgot')}
      </Button>
      <p className="border-t border-line pt-4 text-center text-muted">
        {t('noAccount')} <Link to="/contact?for=demo">{t('askDemo')}</Link>
      </p>
    </PublicFrame>
  );
}
