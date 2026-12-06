import React, { useEffect, useState } from 'react';
import { Check, Copy, Loader2, Mail, MessageCircle, Send } from 'lucide-react';
import { apiService } from '../../services/api';
import OdooUserPicker from './OdooUserPicker';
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
  // Send through Odoo: to the linked Odoo user's email, or any address typed here.
  const [to, setTo] = useState('');
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const [error, setError] = useState('');
  // Direct Odoo chat message (Discuss) to the person's Odoo user.
  const [chatUser, setChatUser] = useState<number | null>(user.odoo_user_id ?? null);
  const [chatSending, setChatSending] = useState(false);
  const [chatSent, setChatSent] = useState('');
  const [chatError, setChatError] = useState('');
  const sendChat = async () => {
    if (!chatUser) return;
    setChatSending(true);
    setChatError('');
    try {
      setChatSent((await apiService.sendOdooChat(chatUser, message)).to);
    } catch (e: any) {
      setChatError(e?.message || t('Could not send'));
    } finally {
      setChatSending(false);
    }
  };
  const [sender, setSender] = useState<{ email: string; name: string } | null>(null);
  useEffect(() => { apiService.getOdooSender().then(setSender); }, []);
  useEffect(() => {
    if (user.odoo_user_id) apiService.getOdooUserEmail(user.odoo_user_id).then((email) => setTo((old) => old || email));
  }, [user.odoo_user_id]);
  const sendViaOdoo = async () => {
    setSending(true);
    setError('');
    try {
      const result = await apiService.sendOdooEmail({ to, odoo_user_id: user.odoo_user_id ?? null, subject: t('Your MeetScribe account'), message });
      setSentTo(result.to);
    } catch (e: any) {
      setError(e?.message || t('Could not send'));
    } finally {
      setSending(false);
    }
  };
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
      <div className="mb-3 rounded-xl border border-violet-200 bg-violet-50/50 p-3 dark:border-violet-500/30 dark:bg-violet-500/5">
        <p className="text-sm font-semibold">{t('Send as an Odoo message')}</p>
        <p className="mb-2 text-xs text-neutral-500 dark:text-neutral-400">{t('A direct chat message in Odoo Discuss to their Odoo user.')}</p>
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <OdooUserPicker value={chatUser} onChange={(id) => { setChatUser(id); setChatSent(''); }} />
          </div>
          <button onClick={sendChat} disabled={chatSending || !chatUser} className="btn-primary !bg-violet-600 hover:!bg-violet-700">
            {chatSending ? <Loader2 className="h-4 w-4 animate-spin" /> : chatSent ? <Check className="h-4 w-4" /> : <MessageCircle className="h-4 w-4" />}
            {chatSent ? t('Sent') : t('Send')}
          </button>
        </div>
        {chatSent && <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">{t('Sent to {name} in Odoo Discuss.', { name: chatSent })}</p>}
        {chatError && <p className="mt-2 break-words text-xs text-red-600 dark:text-red-400">{chatError}</p>}
      </div>

      <div className="mb-3 rounded-xl border border-blue-200 bg-blue-50/50 p-3 dark:border-blue-500/30 dark:bg-blue-500/5">
        <p className="text-sm font-semibold">{t('Send by email through Odoo')}</p>
        <p className="mb-2 text-xs text-neutral-500 dark:text-neutral-400">
          {sender?.email
            ? <>{t('From')}: <span dir="ltr" className="font-medium text-neutral-700 dark:text-neutral-200">{sender.name} &lt;{sender.email}&gt;</span></>
            : t('From the Odoo outgoing mail server')}
        </p>
        <div className="flex gap-2">
          <input dir="ltr" type="email" value={to} onChange={(e) => { setTo(e.target.value); setSentTo(''); }}
            placeholder={t('Email address')} className="input flex-1" />
          <button onClick={sendViaOdoo} disabled={sending || !to.includes('@')} className="btn-primary">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : sentTo ? <Check className="h-4 w-4" /> : <Send className="h-4 w-4 rtl:-scale-x-100" />}
            {sentTo ? t('Sent') : t('Send')}
          </button>
        </div>
        {sentTo && <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">{t('Sent to {email} from Odoo.', { email: sentTo })}</p>}
        {error && <p className="mt-2 break-words text-xs text-red-600 dark:text-red-400">{error}</p>}
        {!user.odoo_user_id && !to && <p className="mt-2 text-xs text-neutral-500">{t('Link the user to Odoo to fill the email automatically.')}</p>}
      </div>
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
