import React, { useState } from 'react';
import { Ban, Loader2, PauseCircle } from 'lucide-react';
import Modal from '../ui/Modal';
import { useSetUserStatus } from '../../hooks/useApi';
import { useI18n } from '../../i18n';
import { User } from '../../types';

interface StatusModalProps {
  user: User;
  action: 'hold' | 'block';
  onClose: () => void;
  onDone: (message: string) => void;
  onError: (message: string) => void;
}

const PRESETS = [1, 3, 7, 14, 30];

function inDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(9, 0, 0, 0);
  // value for <input type="datetime-local">, in local time
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Put an account on hold until a date, or block it until it is unblocked. */
export default function StatusModal({ user, action, onClose, onDone, onError }: StatusModalProps) {
  const { t } = useI18n();
  const setStatus = useSetUserStatus();
  const [until, setUntil] = useState(inDays(7));
  const [reason, setReason] = useState('');
  const isHold = action === 'hold';

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setStatus.mutate(
      { id: user.id, action, reason, until: isHold ? new Date(until).toISOString() : undefined },
      {
        onSuccess: () => { onDone(isHold ? t('{name} is on hold', { name: user.display_name }) : t('{name} is blocked', { name: user.display_name })); onClose(); },
        onError: (err) => onError(err.message),
      },
    );
  };

  return (
    <Modal title={isHold ? t('Put {name} on hold', { name: user.display_name }) : t('Block {name}', { name: user.display_name })} onClose={onClose} width="max-w-md">
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-neutral-500 dark:text-neutral-400">
          {isHold
            ? t('They cannot sign in until the date below; the account opens again by itself. Their meetings stay as they are.')
            : t('They cannot sign in until you unblock them. Their meetings stay as they are.')}
        </p>
        {isHold && (
          <div>
            <label className="label">{t('On hold until')}</label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {PRESETS.map((d) => (
                <button type="button" key={d} onClick={() => setUntil(inDays(d))}
                  className={`chip border ${until === inDays(d) ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300' : 'border-neutral-200 dark:border-neutral-700'}`}>
                  {t(d === 1 ? '{n} day' : '{n} days', { n: d })}
                </button>
              ))}
            </div>
            <input type="datetime-local" value={until} onChange={(e) => setUntil(e.target.value)} className="input" />
          </div>
        )}
        <div>
          <label className="label">{t('Reason (optional, shown to them when they try to sign in)')}</label>
          <input dir="auto" value={reason} onChange={(e) => setReason(e.target.value)} className="input"
            placeholder={isHold ? t('e.g. on vacation') : t('e.g. left the company')} />
        </div>
        <button type="submit" disabled={setStatus.isPending || (isHold && !until)} className={`${isHold ? 'btn-primary' : 'btn-danger'} w-full`}>
          {setStatus.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : isHold ? <PauseCircle className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
          {isHold ? t('Put on hold') : t('Block account')}
        </button>
      </form>
    </Modal>
  );
}
