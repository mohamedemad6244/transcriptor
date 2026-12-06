import React, { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatTime } from '../../utils/time';
import { useI18n } from '../../i18n';

interface NotesPanelProps {
  savedNotes: string;
  currentTime: number;
  onSave: (notes: string) => void;
  saving: boolean;
}

export default function NotesPanel({ savedNotes, currentTime, onSave, saving }: NotesPanelProps) {
  const { t } = useI18n();
  const [text, setText] = useState(savedNotes);
  const [dirty, setDirty] = useState(false);
  const area = useRef<HTMLTextAreaElement | null>(null);

  // Save 1.5 s after the last keystroke
  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => { onSave(text); setDirty(false); }, 1500);
    return () => clearTimeout(timer);
  }, [text, dirty]);

  const insertTime = () => {
    const stamp = `[${formatTime(currentTime)}] `;
    const el = area.current;
    const at = el ? el.selectionStart : text.length;
    setText(text.slice(0, at) + stamp + text.slice(at));
    setDirty(true);
    setTimeout(() => el?.focus(), 0);
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button onClick={insertTime} className="btn-secondary">
          <Clock className="h-4 w-4 text-blue-500" /> {t('Insert current time ({time})', { time: formatTime(currentTime) })}
        </button>
        <span className="text-xs text-neutral-400 dark:text-neutral-500">
          {dirty || saving ? t('Saving...') : t('Saved')}
        </span>
      </div>
      <textarea
        ref={area}
        value={text}
        onChange={(e) => { setText(e.target.value); setDirty(true); }}
        rows={16}
        placeholder={t('Write your notes here: decisions, concerns, things to follow up on...')}
        dir="auto"
        className="input !rounded-2xl !p-5 text-[15px] leading-8 shadow-sm"
      />
      <p className="mt-2 text-xs text-neutral-400 dark:text-neutral-500">
        {t('Notes save automatically and are included in the summary, requirements analysis, and answers.')}
      </p>
    </div>
  );
}
