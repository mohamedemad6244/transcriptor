import React from 'react';
import { AlertCircle, AudioLines, CheckCircle2, Clock, FileAudio, FileVideo, Loader2, Trash2 } from 'lucide-react';
import { useDeleteMeeting, useMeetings, useUploadMeeting } from '../../hooks/useApi';
import UploadCard from '../../components/meeting/UploadCard';
import EmptyState from '../../components/ui/EmptyState';
import { formatTime } from '../../utils/time';
import { MeetingListItem } from '../../types';

interface MeetingsPageProps {
  onOpen: (id: string) => void;
  addToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

function StatusBadge({ meeting }: { meeting: MeetingListItem }) {
  if (meeting.status === 'failed') {
    return (
      <span className="chip bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300">
        <AlertCircle className="h-3 w-3" /> Failed
      </span>
    );
  }
  if (meeting.status === 'transcribed') {
    return (
      <span className="chip bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
        <CheckCircle2 className="h-3 w-3" /> Ready
      </span>
    );
  }
  const pct = meeting.progress_total ? Math.round((meeting.progress_done / meeting.progress_total) * 100) : 0;
  return (
    <span className="chip bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300">
      <Loader2 className="h-3 w-3 animate-spin" /> Transcribing{meeting.progress_total ? ` ${pct}%` : '...'}
    </span>
  );
}

function ListSkeleton() {
  return (
    <ul className="space-y-2">
      {[0, 1, 2].map((i) => (
        <li key={i} className="flex animate-pulse items-center gap-3 rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
          <span className="h-9 w-9 rounded-lg bg-neutral-100 dark:bg-neutral-800" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-1/3 rounded bg-neutral-100 dark:bg-neutral-800" />
            <div className="h-3 w-1/4 rounded bg-neutral-100 dark:bg-neutral-800" />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function MeetingsPage({ onOpen, addToast }: MeetingsPageProps) {
  const { data: meetings = [], isLoading } = useMeetings();
  const upload = useUploadMeeting();
  const remove = useDeleteMeeting();

  const handleUpload = (file: File, context: string) => {
    upload.mutate({ file, context }, {
      onSuccess: (meeting) => {
        addToast('success', 'Upload complete', 'Transcription started. Open the meeting to follow along.');
        onOpen(meeting.id);
      },
      onError: (error) => addToast('error', 'Upload failed', error.message),
    });
  };

  const handleDelete = (meeting: MeetingListItem) => {
    if (confirm(`Delete "${meeting.title}" permanently, with its file and transcript?`)) {
      remove.mutate(meeting.id, { onSuccess: () => addToast('info', 'Deleted', meeting.title) });
    }
  };

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-neutral-900 dark:text-neutral-100">Meetings</h1>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          Upload or record a meeting to transcribe, summarize, and assign its action items.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <div>
          <UploadCard busy={upload.isPending} onUpload={handleUpload} onError={(m) => addToast('error', 'Recording', m)} />
          {upload.isPending && (
            <p className="mt-3 flex items-center gap-2 text-sm text-indigo-600 dark:text-indigo-400">
              <Loader2 className="h-4 w-4 animate-spin" /> Uploading file...
            </p>
          )}
        </div>

        <section>
          <h2 className="mb-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
            My meetings <span className="font-normal text-neutral-400">({meetings.length})</span>
          </h2>
          {isLoading && <ListSkeleton />}
          {!isLoading && meetings.length === 0 && (
            <EmptyState
              icon={<AudioLines className="h-5 w-5" />}
              title="No meetings yet"
              description="Upload a recording or record one from the panel to get your first transcript."
            />
          )}
          <ul className="space-y-2">
            {meetings.map((meeting) => (
              <li
                key={meeting.id}
                className="group flex items-center gap-3 rounded-xl border border-neutral-200 bg-white p-4 transition-colors hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-700"
              >
                <button onClick={() => onOpen(meeting.id)} className="flex min-w-0 flex-1 items-center gap-3 text-start">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
                    {meeting.has_video ? <FileVideo className="h-4.5 w-4.5" /> : <FileAudio className="h-4.5 w-4.5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p dir="auto" className="truncate text-start text-sm font-medium text-neutral-900 dark:text-neutral-100">
                      {meeting.title}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500 dark:text-neutral-400">
                      <span>{new Date(meeting.created_at + 'Z').toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
                      {meeting.duration ? (
                        <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {formatTime(meeting.duration)}</span>
                      ) : null}
                      <StatusBadge meeting={meeting} />
                    </p>
                  </div>
                </button>
                <button
                  onClick={() => handleDelete(meeting)}
                  title="Delete meeting"
                  className="icon-btn opacity-0 group-hover:opacity-100 hover:text-red-600 dark:hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
