import React, { useRef, useState } from 'react';
import { AlertCircle, Download, Loader2 } from 'lucide-react';
import {
  useAsk, useClearChat, useCreateAnalysis, useCreateSummary, useMeeting, useRetry, useSaveNotes, useTranslate,
} from '../../hooks/useApi';
import { apiService } from '../../services/api';
import PlayerPanel from '../../components/meeting/PlayerPanel';
import TranscriptPanel from '../../components/meeting/TranscriptPanel';
import SummaryPanel from '../../components/meeting/SummaryPanel';
import RequirementsPanel from '../../components/meeting/RequirementsPanel';
import NotesPanel from '../../components/meeting/NotesPanel';
import AskPanel from '../../components/meeting/AskPanel';

interface MeetingPageProps {
  meetingId: string;
  addToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

type Tab = 'transcript' | 'summary' | 'requirements' | 'notes' | 'ask';

const tabs: { key: Tab; label: string }[] = [
  { key: 'transcript', label: 'النص' },
  { key: 'summary', label: 'الملخص' },
  { key: 'requirements', label: 'المتطلبات' },
  { key: 'notes', label: 'ملاحظاتي' },
  { key: 'ask', label: 'اسأل' },
];

export default function MeetingPage({ meetingId, addToast }: MeetingPageProps) {
  const { data: meeting, isLoading, isError } = useMeeting(meetingId);
  const summary = useCreateSummary(meetingId);
  const analysis = useCreateAnalysis(meetingId);
  const saveNotes = useSaveNotes(meetingId);
  const translate = useTranslate(meetingId);
  const retry = useRetry(meetingId);
  const ask = useAsk(meetingId);
  const clearChat = useClearChat(meetingId);

  const [tab, setTab] = useState<Tab>('transcript');
  const [currentTime, setCurrentTime] = useState(0);
  const media = useRef<HTMLVideoElement | null>(null);

  const seek = (seconds: number) => {
    if (!media.current) return;
    media.current.currentTime = seconds;
    media.current.play().catch(() => undefined);
  };

  const onError = (title: string) => (error: Error) => addToast('error', title, error.message);

  if (isLoading) return <p className="p-10 text-center text-slate-400">جاري التحميل...</p>;
  if (isError || !meeting) return <p className="p-10 text-center text-red-600">الاجتماع مش موجود.</p>;

  const ready = meeting.status === 'transcribed';
  const pct = meeting.progress_total ? Math.round((meeting.progress_done / meeting.progress_total) * 100) : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{meeting.title}</h1>
          {meeting.context && <p className="mt-1 text-sm text-slate-500">{meeting.context}</p>}
        </div>
        {ready && (
          <div className="flex gap-2">
            <button onClick={() => apiService.downloadExport(meeting.id, 'md').catch(onError('التصدير فشل'))} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs hover:bg-slate-50">
              <Download className="h-3.5 w-3.5" /> تقرير كامل (Markdown)
            </button>
            <button onClick={() => apiService.downloadExport(meeting.id, 'txt').catch(onError('التصدير فشل'))} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs hover:bg-slate-50">
              <Download className="h-3.5 w-3.5" /> النص فقط
            </button>
          </div>
        )}
      </div>

      <PlayerPanel ref={media} meetingId={meeting.id} hasVideo={meeting.has_video} onTimeUpdate={setCurrentTime} />

      {meeting.status === 'failed' && (
        <div className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">التفريغ فشل</p>
            <p className="mt-1 break-words">{meeting.error}</p>
            <button
              onClick={() => retry.mutate(undefined, { onError: onError('إعادة المحاولة فشلت') })}
              disabled={retry.isPending}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {retry.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} جرّب تاني
            </button>
          </div>
        </div>
      )}

      {!ready && meeting.status !== 'failed' && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900">
          <p className="flex items-center gap-2 font-semibold">
            <Loader2 className="h-4 w-4 animate-spin" /> بيتفرّغ الصوت {meeting.progress_total ? `(${meeting.progress_done} من ${meeting.progress_total} قطعة)` : '...'}
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-indigo-100"><div className="h-full bg-indigo-600 transition-all" style={{ width: `${pct}%` }} /></div>
          <p className="mt-2 text-xs opacity-70">ممكن تقفل الصفحة وترجع، التفريغ بيكمل في الخلفية.</p>
        </div>
      )}

      {ready && (
        <>
          <nav className="flex gap-1 overflow-x-auto border-b border-slate-200">
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`whitespace-nowrap border-b-2 px-4 py-2 text-sm font-semibold ${tab === t.key ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
              >
                {t.label}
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
              onTranslate={() => translate.mutate(undefined, { onError: onError('الترجمة فشلت') })}
              currentTime={currentTime}
              onSeek={seek}
            />
          )}

          {tab === 'summary' && (
            <SummaryPanel
              summary={meeting.summary}
              loading={summary.isPending}
              onGenerate={() => summary.mutate(undefined, { onError: onError('التلخيص فشل') })}
              onSeek={seek}
            />
          )}

          {tab === 'requirements' && (
            <RequirementsPanel
              analysis={meeting.analysis}
              loading={analysis.isPending}
              onGenerate={() => analysis.mutate(undefined, { onError: onError('التحليل فشل') })}
              onSeek={seek}
            />
          )}

          {tab === 'notes' && (
            <NotesPanel
              savedNotes={meeting.notes}
              currentTime={currentTime}
              saving={saveNotes.isPending}
              onSave={(notes) => saveNotes.mutate(notes, { onError: onError('حفظ الملاحظات فشل') })}
            />
          )}

          {tab === 'ask' && (
            <AskPanel
              chat={meeting.chat}
              asking={ask.isPending}
              onAsk={(q) => ask.mutate(q, { onError: onError('السؤال فشل') })}
              onClear={() => clearChat.mutate(undefined)}
              onSeek={seek}
            />
          )}
        </>
      )}
    </div>
  );
}
