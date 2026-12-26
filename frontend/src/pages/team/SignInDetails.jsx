import { useState } from 'react';
import { api } from '../../api/index.js';
import { orElse, useLoad } from '../../app/hooks.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useAction, useToast } from '../../app/toast.jsx';
import { Button, Dialog, Notice } from '../../ui/index.jsx';
import { useSession } from '../../app/session.jsx';

// The temporary password is shown one time. It can be copied, or sent through Odoo.
export default function SignInDetails({ user, onClose }) {
  const { t } = usePrefs();
  const toast = useToast();
  const [run, busy] = useAction();
  const [sent, setSent] = useState([]);
  const { can } = useSession();
  const odoo = can('messageOdoo') && user.odoo_user_id;
  const load = useLoad(async () =>
    odoo ? { to: await orElse(api.odooUserEmail(odoo), ''), from: await orElse(api.odooSender(), '') } : {},
  );
  const message = t('signInMessage', {
    name: user.display_name || user.username,
    link: `${location.origin}/login`,
    username: user.username,
    password: user.temporary_password,
  });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      toast.done(t('copied'));
    } catch {
      toast.fail(new Error(t('copyFailed')));
    }
  };
  const send = (how, work) =>
    run(
      async () => {
        await work();
        setSent((x) => [...x, how]);
      },
      t('messageSent'),
      how,
    );
  return (
    <Dialog
      title={t('signInDetails')}
      intro={t('signInDetailsText')}
      onClose={onClose}
      footer={
        <Button kind="main" onClick={onClose}>
          {t('done')}
        </Button>
      }
    >
      <pre dir="auto" className="rounded-md bg-bg p-4 font-sans whitespace-pre-wrap">
        {message}
      </pre>
      <div className="flex flex-wrap gap-2">
        <Button icon="copy" onClick={copy}>
          {t('copy')}
        </Button>
        {odoo && (
          <Button
            icon="send"
            busy={busy === 'chat'}
            disabled={sent.includes('chat')}
            onClick={() => send('chat', () => api.sendChat(odoo, message))}
          >
            {t('sendByChat')}
          </Button>
        )}
        {odoo && (
          <Button
            icon="send"
            busy={busy === 'mail'}
            disabled={sent.includes('mail')}
            onClick={() =>
              send('mail', () => api.sendEmail({ odoo_user_id: odoo, to: load.data?.to ?? '', subject: t('signInSubject'), message }))
            }
          >
            {t('sendByEmail')}
          </Button>
        )}
      </div>
      {load.data?.to && <p className="text-sm text-muted">{t('emailFromTo', { from: load.data.from || 'Odoo', to: load.data.to })}</p>}
      {!user.odoo_user_id && can('messageOdoo') && <Notice kind="neutral">{t('notInOdoo')}</Notice>}
    </Dialog>
  );
}
