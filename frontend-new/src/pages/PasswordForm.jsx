import { useState } from 'react';
import { api } from '../api/index.js';
import { usePrefs } from '../app/prefs.jsx';
import { useAction } from '../app/toast.jsx';
import { Button, Input } from '../ui/index.jsx';

export const MIN_PASSWORD = 6;

export default function PasswordForm({ temporary, action, onDone }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const [bad, setBad] = useState({});
  const submit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const { old, next } = Object.fromEntries(new FormData(form));
    const wrong = { old: !old, next: next.length < MIN_PASSWORD };
    setBad(wrong);
    if (wrong.old || wrong.next) return form.elements[wrong.old ? 'old' : 'next'].focus();
    if (await run(() => api.changePassword(old, next), t('passwordChanged'))) {
      form.reset();
      onDone?.();
    }
  };
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <Input
        name="old"
        type="password"
        dir="ltr"
        autoComplete="current-password"
        label={t(temporary ? 'temporaryPassword' : 'currentPassword')}
        error={bad.old && t('needPassword')}
      />
      <Input
        name="next"
        type="password"
        dir="ltr"
        autoComplete="new-password"
        label={t('newPassword')}
        help={t('passwordHelp', { n: MIN_PASSWORD })}
        error={bad.next && t('passwordShort', { n: MIN_PASSWORD })}
      />
      <Button type="submit" kind="main" busy={!!busy} className="self-start">
        {action}
      </Button>
    </form>
  );
}
