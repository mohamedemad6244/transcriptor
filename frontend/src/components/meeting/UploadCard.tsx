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
        onError('No audio in what you shared. For tab recording, tick "Share tab audio".');
        return;
      }

      const audioOnly = new MediaStream(stream.getAudioTracks());
      const rec = new MediaRecorder(audioOnly);
      chunks.current = [];
      rec.ondataavailable = (e) => chunks.current.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const file = new File(chunks.current, `recording-${new Date().toISOString().slice(0, 16)}.webm`, { type: 'audio/webm' });
        onUpload(file, context);
        setRecording(null);
      };
      rec.start();
      recorder.current = rec;
      setRecording(mode);
    } catch (e: any) {
      onError(e?.message || 'Could not start recording');
    }
  };

  const stopRecording = () => recorder.current?.stop();

  return (
    <section className="card p-5">
      <h2 className="mb-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">New meeting</h2>

      <label className="label">What is the meeting about? (optional, improves the transcript and analysis)</label>
      <input
        value={context}
        onChange={(e) => setContext(e.target.value)}
        placeholder="e.g. HR system requirements review with the client"
        className="input mb-4"
        dir="auto"
      />

      <div className="flex flex-wrap gap-2">
        <label className={`btn-primary cursor-pointer ${busy ? 'pointer-events-none opacity-50' : ''}`}>
          <Upload className="h-4 w-4" /> Upload audio or video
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
          <button onClick={stopRecording} className="btn-danger">
            <Square className="h-4 w-4" /> Stop recording
          </button>
        ) : (
          <>
            <button disabled={busy} onClick={() => startRecording('mic')} className="btn-secondary">
              <Mic className="h-4 w-4" /> Record mic
            </button>
            <button disabled={busy} onClick={() => startRecording('tab')} className="btn-secondary">
              <MonitorSpeaker className="h-4 w-4" /> Record tab (Meet / Zoom)
            </button>
          </>
        )}
      </div>

      {recording && <p className="mt-3 text-sm text-red-600 dark:text-red-400">Recording... press Stop when the meeting ends.</p>}
      <p className="mt-3 text-xs text-neutral-400 dark:text-neutral-500">
        Supported: mp3, wav, m4a, ogg, flac, webm, mp4. Large files are compressed automatically (needs ffmpeg).
      </p>
    </section>
  );
}
