import React, { useState } from 'react';
import { Check, Copy, Link2, Loader2, Trash2 } from 'lucide-react';
import Modal from '../ui/Modal';
import { useCreateShare, useRevokeShare, useShares } from '../../hooks/useApi';
import { apiService } from '../../services/api';
import { useI18n } from '../../i18n';
import type { AddToast } from '../../App';

interface ShareModalProps {
  meetingId: string;
  onClose: () => void;
  addToast: AddToast;
}

/** Create, copy and revoke read-only public links to the meeting summary. */
export default function ShareModal({ meetingId, onClose, addToast }: ShareModalProps) {
  const { t, locale } = useI18n();
  const shares = useShares(meetingId, true);
  const create = useCreateShare(meetingId);
  const revoke = useRevokeShare(meetingId);
  const [days, setDays] = useState('30');
  const [withTranscript, setWithTranscript] = useState(false);
  const [copied, setCopied] = useState('');

  const copy = async (token: string) => {
    try {
      await navigator.clipboard.writeText(apiService.shareUrl(token));
      setCopied(token);
      setTimeout(() => setCopied(''), 1500);
    } catch {
      addToast('error', t('Could not copy'), apiService.shareUrl(token));
    }
  };

  const onCreate = () => {
    create.mutate({ days: days === 'never' ? null : Number(days), include_transcript: withTranscript }, {
      onSuccess: (link) => copy(link.token),
      onError: (e) => addToast('error', t('Could not create the link'), e.message),
    });
  };

  return (
    <Modal title={t('Share meeting')} onClose={onClose}>
      <p className="mb-4 text-sm text-neutral-500 dark:text-neutral-400">
        {t('Anyone with the link can read the summary and action items, without signing in. Notes, chat and the recording are never shared.')}
      </p>

      <div className="space-y-3 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm text-neutral-600 dark:text-neutral-300">{t('Link valid for')}</label>
          <select value={days} onChange={(e) => setDays(e.target.value)} className="input !w-auto !py-1.5 text-sm">
            <option value="1">{t('1 day')}</option>
            <option value="7">{t('7 days')}</option>
            <option value="30">{t('30 days')}</option>
            <option value="90">{t('90 days')}</option>
            <option value="never">{t('No expiry')}</option>
          </select>
        </div>
        <label className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
          <input type="checkbox" checked={withTranscript} onChange={(e) => setWithTranscript(e.target.checked)} />
          {t('Include the full transcript')}
        </label>
        <button onClick={onCreate} disabled={create.isPending} className="btn-primary w-full justify-center">
          {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />} {t('Create link and copy')}
        </button>
      </div>

      <h3 className="mb-2 mt-5 text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t('Active links')}</h3>
      {(shares.data || []).length === 0 ? (
        <p className="text-sm text-neutral-400">{t('No active links.')}</p>
      ) : (
        <ul className="space-y-2">
          {shares.data!.map((link) => (
            <li key={link.token} className="flex items-center gap-2 rounded-lg border border-neutral-100 px-3 py-2 text-xs dark:border-neutral-800">
              <span className="min-w-0 flex-1">
                <span dir="ltr" className="block truncate font-mono text-neutral-600 dark:text-neutral-300">{apiService.shareUrl(link.token)}</span>
                <span className="text-neutral-400">
                  {link.expires_at
                    ? t('until {date}', { date: new Date(link.expires_at + 'Z').toLocaleDateString(locale) })
                    : t('No expiry')}
                  {link.include_transcript ? ` · ${t('with transcript')}` : ''} · {link.created_by}
                </span>
              </span>
              <button onClick={() => copy(link.token)} title={t('Copy')} className="icon-btn !p-1.5">
                {copied === link.token ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              </button>
              <button
                onClick={() => revoke.mutate(link.token, { onSuccess: () => addToast('info', t('Link revoked')) })}
                title={t('Revoke')}
                className="icon-btn !p-1.5 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
