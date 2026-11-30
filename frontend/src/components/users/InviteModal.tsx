import React, { useState } from 'react';
import { Check, Copy, Mail, MessageCircle } from 'lucide-react';
import Modal from '../ui/Modal';
import { useI18n } from '../../i18n';
import { CreatedUser } from '../../types';

interface InviteModalProps {
  user: CreatedUser;
  reset?: boolean;
  onClose: () => void;
}

/**
 * Shows the sign-in details once, ready to send. Nothing is emailed by the server:
 * "Email" and "WhatsApp" open the admin's own app with the message filled in.
 */
export default function InviteModal({ user, reset = false, onClose }: InviteModalProps) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const url = window.location.origin;
  const message = t(
    'Hi {name},\n\nYou have an account on MeetScribe.\nLink: {url}\nUsername: {username}\nTemporary password: {password}\n\nYou will choose your own password the first time you sign in.',
    { name: user.display_name || user.username, url, username: user.username, password: user.temporary_password },
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* the text stays selectable below */
    }
  };

  return (
    <Modal title={reset ? t('New temporary password') : t('User created')} onClose={onClose}>
      <p className="mb-3 text-sm text-neutral-500 dark:text-neutral-400">
        {t('Send these details to {name}. The temporary password is shown only now.', { name: user.display_name || user.username })}
      </p>
      <dl className="mb-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-xl bg-neutral-50 p-4 text-sm dark:bg-neutral-800/50">
        <dt className="text-neutral-500">{t('Username')}</dt>
        <dd dir="ltr" className="text-end font-mono font-semibold">{user.username}</dd>
        <dt className="text-neutral-500">{t('Temporary password')}</dt>
        <dd dir="ltr" className="text-end font-mono font-semibold tracking-wider">{user.temporary_password}</dd>
      </dl>
      <textarea readOnly value={message} rows={7} dir="auto" className="input mb-3 !text-xs" onFocus={(e) => e.target.select()} />
      <div className="grid gap-2 sm:grid-cols-3">
        <button onClick={copy} className="btn-primary justify-center">
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? t('Copied') : t('Copy message')}
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noreferrer"
          className="btn-secondary justify-center"
        >
          <MessageCircle className="h-4 w-4" /> WhatsApp
        </a>
        <a
          href={`mailto:?subject=${encodeURIComponent(t('Your MeetScribe account'))}&body=${encodeURIComponent(message)}`}
          className="btn-secondary justify-center"
        >
          <Mail className="h-4 w-4" /> {t('Email')}
        </a>
      </div>
    </Modal>
  );
}
