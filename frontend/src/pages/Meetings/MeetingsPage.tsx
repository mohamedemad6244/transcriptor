import React from 'react';
import { AlertCircle, Clock, FileAudio, FileVideo, Loader2, Trash2 } from 'lucide-react';
import { useDeleteMeeting, useMeetings, useUploadMeeting } from '../../hooks/useApi';
import UploadCard from '../../components/meeting/UploadCard';
import { formatTime } from '../../utils/time';
import { MeetingListItem } from '../../types';

interface MeetingsPageProps {
  onOpen: (id: string) => void;
  addToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

function StatusBadge({ meeting }: { meeting: MeetingListItem }) {
  if (meeting.status === 'failed') {
    return <span className="inline-flex items-center gap-1 text-xs text-red-600"><AlertCircle className="h-3.5 w-3.5" /> فشل</span>;
  }
  if (meeting.status === 'transcribed') {
    return <span className="text-xs text-emerald-600">جاهز</span>;
  }
  const pct = meeting.progress_total ? Math.round((meeting.progress_done / meeting.progress_total) * 100) : 0;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-indigo-600">
      <Loader2 className="h-3.5 w-3.5 animate-spin" /> بيتفرّغ {meeting.progress_total ? `${pct}%` : '...'}
    </span>
  );
}

export default function MeetingsPage({ onOpen, addToast }: MeetingsPageProps) {
  const { data: meetings = [], isLoading } = useMeetings();
  const upload = useUploadMeeting();
  const remove = useDeleteMeeting();

  const handleUpload = (file: File, context: string) => {
    upload.mutate({ file, context }, {
      onSuccess: (meeting) => {
        addToast('success', 'اترفع', 'التفريغ بدأ. ممكن تفتح الاجتماع وتتابع.');
        onOpen(meeting.id);
      },
      onError: (error) => addToast('error', 'الرفع فشل', error.message),
    });
  };

  const handleDelete = (meeting: MeetingListItem) => {
    if (confirm(`تمسح "${meeting.title}" نهائياً مع الملف والنص؟`)) {
      remove.mutate(meeting.id, { onSuccess: () => addToast('info', 'اتمسح', meeting.title) });
    }
  };

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[22rem_1fr]">
      <div>
        <UploadCard busy={upload.isPending} onUpload={handleUpload} onError={(m) => addToast('error', 'التسجيل', m)} />
        {upload.isPending && <p className="mt-3 flex items-center gap-2 text-sm text-indigo-600"><Loader2 className="h-4 w-4 animate-spin" /> بيترفع الملف...</p>}
      </div>

      <section>
        <h2 className="mb-3 text-lg font-bold">اجتماعاتي ({meetings.length})</h2>
        {isLoading && <p className="text-sm text-slate-400">جاري التحميل...</p>}
        {!isLoading && meetings.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            مفيش اجتماعات لسه. ارفع تسجيل أو سجّل اجتماع من اليمين.
          </div>
        )}
        <ul className="space-y-3">
          {meetings.map((meeting) => (
            <li key={meeting.id} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <button onClick={() => onOpen(meeting.id)} className="flex flex-1 items-center gap-3 text-start">
                {meeting.has_video ? <FileVideo className="h-8 w-8 text-indigo-500" /> : <FileAudio className="h-8 w-8 text-indigo-500" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{meeting.title}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span>{new Date(meeting.created_at + 'Z').toLocaleString('ar-EG')}</span>
                    {meeting.duration ? <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {formatTime(meeting.duration)}</span> : null}
                    <StatusBadge meeting={meeting} />
                  </p>
                  {meeting.status === 'failed' && meeting.error && <p className="mt-1 truncate text-xs text-red-600">{meeting.error}</p>}
                </div>
              </button>
              <button onClick={() => handleDelete(meeting)} aria-label="مسح" className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600">
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
