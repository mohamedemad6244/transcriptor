import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { useI18n } from '../../i18n';
import { parseMeetingLink } from '../../utils/meetingLink';

export default function OnlineMeetingPanel() {
  const { t } = useI18n();
  const [input, setInput] = useState('');
  const link = parseMeetingLink(input);
  const invalid = !!input.trim() && !link;
  return (
    <section className="mb-4 space-y-3 rounded-xl border border-neutral-200 p-4 dark:border-neutral-700">
      <label className="block">
        <span className="label">{t('Meeting link')}</span>
        <input type="url" dir="ltr" className="input" autoComplete="off" spellCheck={false}
          placeholder="Google Meet, Zoom, Microsoft Teams" value={input}
          aria-invalid={invalid} onChange={e => setInput(e.target.value)} />
      </label>
      <div aria-live="polite">
        {invalid && <p className="text-sm text-red-600 dark:text-red-400">{t('Paste a direct HTTPS invitation link from Google Meet, Zoom or Teams.')}</p>}
        {link && <a href={link.href} target="_blank" rel="noopener noreferrer"
          className="btn-primary w-full justify-center">
          <ExternalLink className="h-4 w-4" /> {t('Join in browser')} · {link.platform}
        </a>}
      </div>
      <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
        {t('Join in a browser tab. With permission to record, return here and choose “Record meeting + my mic”. Select the meeting tab and share its audio.')}
      </p>
      <p className="text-xs text-neutral-500 dark:text-neutral-400">
        {t('If tab audio is unavailable, upload a recording instead.')}
      </p>
    </section>
  );
}
