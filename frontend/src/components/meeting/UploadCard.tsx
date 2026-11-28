import React, { useRef, useState } from 'react';
import { Mic, MonitorSpeaker, Square, Upload } from 'lucide-react';

interface UploadCardProps {
  busy: boolean;
  onUpload: (file: File, context: string) => void;
  onError: (message: string) => void;
}

type RecordMode = 'mic' | 'tab';

export default function UploadCard({ busy, onUpload, onError }: UploadCardProps) {
  const [context, setContext] = useState('');
  const [recording, setRecording] = useState<RecordMode | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  const startRecording = async (mode: RecordMode) => {
    try {
      const stream =
        mode === 'mic'
          ? await navigator.mediaDevices.getUserMedia({ audio: true })
          : await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });

      if (stream.getAudioTracks().length === 0) {
        stream.getTracks().forEach((t) => t.stop());
        onError('مفيش صوت في اللي اخترته. في تسجيل التاب لازم تعلّم "Share tab audio".');
        return;
      }

      const audioOnly = new MediaStream(stream.getAudioTracks());
      const rec = new MediaRecorder(audioOnly);
      chunks.current = [];
      rec.ondataavailable = (e) => chunks.current.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const file = new File(chunks.current, `تسجيل-${new Date().toISOString().slice(0, 16)}.webm`, { type: 'audio/webm' });
        onUpload(file, context);
        setRecording(null);
      };
      rec.start();
      recorder.current = rec;
      setRecording(mode);
    } catch (e: any) {
      onError(e?.message || 'مقدرتش أبدأ التسجيل');
    }
  };

  const stopRecording = () => recorder.current?.stop();

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="mb-3 text-lg font-bold">اجتماع جديد</h2>

      <label className="mb-1 block text-sm text-slate-600">الاجتماع عن إيه؟ (اختياري، بيحسّن التفريغ والتحليل)</label>
      <input
        value={context}
        onChange={(e) => setContext(e.target.value)}
        placeholder="مثال: متطلبات نظام الموارد البشرية مع العميل"
        className="mb-4 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
      />

      <div className="flex flex-wrap gap-2">
        <label className={`flex cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 ${busy || recording ? 'pointer-events-none opacity-50' : ''}`}>
          <Upload className="h-4 w-4" /> ارفع ملف صوت أو فيديو
          <input
            type="file"
            accept="audio/*,video/mp4,video/webm"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUpload(file, context);
              e.target.value = '';
            }}
          />
        </label>

        {recording ? (
          <button onClick={stopRecording} className="flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white">
            <Square className="h-4 w-4" /> إيقاف التسجيل
          </button>
        ) : (
          <>
            <button disabled={busy} onClick={() => startRecording('mic')} className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-50">
              <Mic className="h-4 w-4" /> سجّل من الميكروفون
            </button>
            <button disabled={busy} onClick={() => startRecording('tab')} className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-50">
              <MonitorSpeaker className="h-4 w-4" /> سجّل صوت تاب (Meet / Zoom)
            </button>
          </>
        )}
      </div>

      {recording && <p className="mt-3 text-sm text-red-600">جاري التسجيل... دوس إيقاف لما الاجتماع يخلص.</p>}
      <p className="mt-3 text-xs text-slate-400">المدعوم: mp3, wav, m4a, ogg, flac, webm, mp4. الملفات الكبيرة بتتقسم لوحدها (محتاج ffmpeg).</p>
    </section>
  );
}
