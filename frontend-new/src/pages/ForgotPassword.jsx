import { useState } from 'react';
import { api } from '../api/index.js';
import { usePrefs } from '../app/prefs.jsx';
import { useAction } from '../app/toast.jsx';
import { Button, H1, Input } from '../ui/index.jsx';
import PublicFrame from './PublicFrame.jsx';

export default function ForgotPassword() {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const [sent, setSent] = useState(false);
  const [bad, setBad] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    setBad(!f.username.trim());
    if (f.username.trim() && (await run(() => api.askForReset({ username: f.username.trim(), workspace: f.workspace.trim() }))))
      setSent(true);
  };
  return (
    <PublicFrame>
      <div>
        <H1>{t(sent ? 'resetSent' : 'forgotTitle')}</H1>
        <p className="text-muted">{t(sent ? 'resetSentText' : 'forgotText')}</p>
      </div>
      {!sent && (
        <form noValidate onSubmit={submit} className="flex flex-col gap-5">
          <Input
            size="lg"
            name="username"
            label={t('username')}
            autoComplete="username"
            autoCapitalize="none"
            dir="ltr"
            error={bad && t('needUsername')}
          />
          <Input size="lg" name="workspace" label={t('workspace')} optional />
          <Button type="submit" kind="main" size="lg" busy={!!busy}>
            {t('sendRequest')}
          </Button>
        </form>
      )}
      <Button kind="quiet" to="/login" className="self-center">
        {t('backToSignIn')}
      </Button>
    </PublicFrame>
  );
}
