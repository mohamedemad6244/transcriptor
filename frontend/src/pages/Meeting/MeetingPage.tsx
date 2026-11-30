import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, Download, Loader2 } from 'lucide-react';
import {
  useAsk, useClearChat, useCreateAnalysis, useCreateSummary, useMeeting, useRenameSpeakers, useRetry, useSaveNotes, useTranslate,
} from '../../hooks/useApi';
import { apiService } from '../../services/api';
import PlayerPanel from '../../components/meeting/PlayerPanel';
import TranscriptPanel from '../../components/meeting/TranscriptPanel';
import SummaryPanel from '../../components/meeting/SummaryPanel';
import RequirementsPanel from '../../components/meeting/RequirementsPanel';
import NotesPanel from '../../components/meeting/NotesPanel';
import AskPanel from '../../components/meeting/AskPanel';
import { useI18n } from '../../i18n';

interface MeetingPageProps {
  meetingId: string;
  addToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

type Tab = 'transcript' | 'summary' | 'requirements' | 'notes' | 'ask';

const tabs: { key: Tab; label: string }[] = [
  { key: 'transcript', label: 'Transcript' },
  { key: 'summary', label: 'Summary' },
  { key: 'requirements', label: 'Requirements' },
  { key: 'notes', label: 'My notes' },
  { key: 'ask', label: 'Ask' },
];

export default function MeetingPage({ meetingId, addToast }: MeetingPageProps) {
  const { t } = useI18n();
  const { data: meeting, isLoading, isError } = useMeeting(meetingId);
  const summary = useCreateSummary(meetingId);
  const analysis = useCreateAnalysis(meetingId);
  const saveNotes = useSaveNotes(meetingId);
  const translate = useTranslate(meetingId);
  const retry = useRetry(meetingId);
  const renameSpeakers = useRenameSpeakers(meetingId);
  const ask = useAsk(meetingId);
  const clearChat = useClearChat(meetingId);

  // The open tab and the player position live in the URL (?tab=summary&t=83), so a
  // refresh, the back button or a shared link opens the same place.
  const [params, setParams] = useSearchParams();
  const tab: Tab = tabs.some((x) => x.key === params.get('tab')) ? (params.get('tab') as Tab) : 'transcript';
  const setTab = (next: Tab) => setParams((p) => { p.set('tab', next); return p; }, { replace: true });
  const startAt = Number(params.get('t') || 0);
  const [currentTime, setCurrentTime] = useState(0);
  const media = useRef<HTMLVideoElement | null>(null);

  // Jump to ?t= once the media element exists.
  useEffect(() => {
    if (!startAt || !media.current) return;
    const el = media.current;
    const go = () => { el.currentTime = startAt; };
    if (el.readyState >= 1) go(); else el.addEventListener('loadedmetadata', go, { once: true });
  }, [startAt, meeting?.id]);

  const seek = (seconds: number) => {
    if (!media.current) return;
    media.current.currentTime = seconds;
    media.current.play().catch(() => undefined);
  };

  const onError = (title: string) => (error: Error) => addToast('error', title, error.message);

  if (isLoading) {
    return (
      <div className="flex justify-center py-20 text-neutral-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }
  if (isError || !meeting) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
        {t('This meeting could not be found.')}
      </div>
    );
  }

  const ready = meeting.status === 'transcribed';
  const pct = meeting.progress_total ? Math.round((meeting.progress_done / meeting.progress_total) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 dir="auto" className="text-start text-xl font-semibold text-neutral-900 dark:text-neutral-100">
            {meeting.title}
          </h1>
          {meeting.context && (
            <p dir="auto" className="mt-1 text-start text-sm text-neutral-500 dark:text-neutral-400">{meeting.context}</p>
          )}
        </div>
        {ready && (
          <div className="flex gap-2">
            <button onClick={() => apiService.downloadExport(meeting.id, 'md').catch(onError(t('Export failed')))} className="btn-secondary !py-1.5 text-xs">
              <Download className="h-3.5 w-3.5" /> {t('Full report (.md)')}
            </button>
            <button onClick={() => apiService.downloadExport(meeting.id, 'txt').catch(onError(t('Export failed')))} className="btn-secondary !py-1.5 text-xs">
              <Download className="h-3.5 w-3.5" /> {t('Transcript (.txt)')}
            </button>
          </div>
        )}
      </div>

      <PlayerPanel ref={media} meetingId={meeting.id} hasVideo={meeting.has_video} onTimeUpdate={setCurrentTime} />

      {meeting.status === 'failed' && (
        <div className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">{t('Transcription failed')}</p>
            <p className="mt-1 break-words opacity-90">{meeting.error}</p>
            <button
              onClick={() => retry.mutate(undefined, { onError: onError(t('Retry failed')) })}
              disabled={retry.isPending}
              className="btn-danger mt-3 !py-1.5 text-xs"
            >
              {retry.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} {t('Try again')}
            </button>
          </div>
        </div>
      )}

      {!ready && meeting.status !== 'failed' && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200">
          <p className="flex items-center gap-2 font-semibold">
            <Loader2 className="h-4 w-4 animate-spin" />
            {meeting.progress_total > 1
              ? t('Transcribing ({done} of {total} parts)', { done: meeting.progress_done, total: meeting.progress_total })
              : t('Transcribing...')}
          </p>
          {meeting.progress_total > 1 && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-indigo-100 dark:bg-indigo-500/20">
              <div className="h-full bg-indigo-600 transition-all dark:bg-indigo-400" style={{ width: `${pct}%` }} />
            </div>
          )}
          <p className="mt-2 text-xs opacity-70">
            {t('You can close this page and come back; transcription continues in the background.')}
          </p>
        </div>
      )}

      {ready && (
        <>
          <nav className="flex gap-1 overflow-x-auto border-b border-neutral-200 dark:border-neutral-800">
            {tabs.map((item) => (
              <button
                key={item.key}
                onClick={() => setTab(item.key)}
                className={`whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
                  tab === item.key
                    ? 'border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300'
                    : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
                }`}
              >
                {t(item.label)}
              </button>
            ))}
          </nav>

          {tab === 'transcript' && (
            <TranscriptPanel
              segments={meeting.segments}
              segmentsEn={meeting.segments_en}
              translateStatus={meeting.translate_status}
              translateError={meeting.translate_error}
              translating={translate.isPending}
              onTranslate={() => translate.mutate(undefined, { onError: onError(t('Translation failed')) })}
              renaming={renameSpeakers.isPending}
              onRenameSpeakers={(renames) =>
                renameSpeakers.mutate(renames, {
                  onSuccess: () => addToast('success', t('Speakers renamed'), t('Transcript and summary updated.')),
                  onError: onError(t('Rename failed')),
                })
              }
              currentTime={currentTime}
              onSeek={seek}
            />
          )}

          {tab === 'summary' && (
            <SummaryPanel
              summary={meeting.summary}
              loading={summary.isPending}
              onGenerate={() => summary.mutate(undefined, { onError: onError(t('Summarization failed')) })}
              onSeek={seek}
            />
          )}

          {tab === 'requirements' && (
            <RequirementsPanel
              analysis={meeting.analysis}
              loading={analysis.isPending}
              onGenerate={() => analysis.mutate(undefined, { onError: onError(t('Analysis failed')) })}
              onSeek={seek}
            />
          )}

          {tab === 'notes' && (
            <NotesPanel
              savedNotes={meeting.notes}
              currentTime={currentTime}
              saving={saveNotes.isPending}
              onSave={(notes) => saveNotes.mutate(notes, { onError: onError(t('Saving notes failed')) })}
            />
          )}

          {tab === 'ask' && (
            <AskPanel
              chat={meeting.chat}
              asking={ask.isPending}
              onAsk={(q) => ask.mutate(q, { onError: onError(t('Question failed')) })}
              onClear={() => clearChat.mutate(undefined)}
              onSeek={seek}
            />
          )}
        </>
      )}
    </div>
  );
}
