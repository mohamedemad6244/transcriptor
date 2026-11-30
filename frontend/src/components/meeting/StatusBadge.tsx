import React from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { MeetingListItem } from '../../types';
import { useI18n } from '../../i18n';

/** Ready / Failed / Transcribing NN%, with an optional thin progress bar. */
export default function StatusBadge({ meeting, withBar = false }: { meeting: MeetingListItem; withBar?: boolean }) {
  const { t } = useI18n();
  if (meeting.status === 'failed') {
    return (
      <span className="chip bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300">
        <AlertCircle className="h-3 w-3" /> {t('Failed')}
      </span>
    );
  }
  if (meeting.status === 'transcribed') {
    return (
      <span className="chip bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
        <CheckCircle2 className="h-3 w-3" /> {t('Ready')}
      </span>
    );
  }
  const pct = meeting.progress_total ? Math.round((meeting.progress_done / meeting.progress_total) * 100) : 0;
  return (
    <span className="inline-flex flex-col gap-1">
      <span className="chip bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300">
        <Loader2 className="h-3 w-3 animate-spin" /> {t('Transcribing')}{meeting.progress_total ? ` ${pct}%` : '...'}
      </span>
      {withBar && meeting.progress_total > 0 && (
        <span className="block h-1 w-24 overflow-hidden rounded-full bg-indigo-100 dark:bg-indigo-500/20">
          <span className="block h-full bg-indigo-600 transition-all dark:bg-indigo-400" style={{ width: `${pct}%` }} />
        </span>
      )}
    </span>
  );
}
