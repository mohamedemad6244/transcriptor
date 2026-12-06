import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Headphones } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useI18n } from '../../i18n';
import { OpenTask } from '../../types';
import { formatTime, parseTime } from '../../utils/time';

export default function MeetingCueSheet({ tasks }: { tasks: OpenTask[] }) {
  const { t } = useI18n();
  const [position, setPosition] = useState(0);
  const cues = tasks.flatMap(task => {
    const label = task.time?.trim().replace(/^\[|\]$/g, '');
    return label && /^(?:\d+:)?\d+:[0-5]\d$/.test(label) ? [{ task, seconds: parseTime(label) }] : [];
  });
  if (!cues.length) return null;
  const current = Math.min(position, cues.length - 1);
  const { task, seconds } = cues[current];
  return (
    <section aria-label={t('Meeting cue sheet')} className="card flex flex-wrap items-center gap-x-5 gap-y-3 p-4">
      <div className="flex min-w-0 items-center gap-3 sm:max-w-1/3">
        <span className="section-icon bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"><Headphones className="h-5 w-5" /></span>
        <div className="min-w-0"><p className="label">{t('Meeting cue sheet')}</p><strong dir="auto" className="block truncate">{task.meeting_title}</strong></div>
      </div>
      <div className="min-w-0 basis-full sm:flex-1" aria-live="polite">
        <div className="mb-2 flex h-1 gap-1" aria-hidden="true">{cues.map((_,i) => <span key={i} className={'flex-1 rounded-full ' + (i === current ? 'bg-blue-600' : 'bg-neutral-200 dark:bg-neutral-700')} />)}</div>
        <p dir="auto" className="truncate text-sm text-neutral-600 dark:text-neutral-300">{task.task}</p>
      </div>
      <div className="flex items-center gap-1">
        <button disabled={cues.length < 2} aria-label={t('Previous')} className="icon-btn disabled:opacity-30" onClick={() => setPosition((current + cues.length - 1) % cues.length)}><ChevronLeft className="h-4 w-4 rtl:rotate-180" /></button>
        <Link className="btn-secondary font-mono text-xs" to={'/meetings/' + encodeURIComponent(task.meeting_id) + '?tab=transcript&t=' + seconds} aria-label={t('Transcript') + ' ' + formatTime(seconds)}>{formatTime(seconds)} ↗</Link>
        <button disabled={cues.length < 2} aria-label={t('Next')} className="icon-btn disabled:opacity-30" onClick={() => setPosition((current + 1) % cues.length)}><ChevronRight className="h-4 w-4 rtl:rotate-180" /></button>
      </div>
    </section>
  );
}
