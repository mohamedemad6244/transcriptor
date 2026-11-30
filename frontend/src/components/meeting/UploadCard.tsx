import React, { useRef, useState } from 'react';
import { Mic, MonitorSpeaker, Square, Upload } from 'lucide-react';
import { useI18n } from '../../i18n';

interface UploadCardProps {
  busy: boolean;
  onUpload: (file: File, context: string) => void;
  onError: (message: string) => void;
}

type RecordMode = 'mic' | 'tab';

export default function UploadCard({ busy, onUpload, onError }: UploadCardProps) {
  const { t } = useI18n();
  const [context, setContext] = useState('');
  const [recording, setRecording] = useState<RecordMode | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  const startRecording = async (mode: RecordMode) => {
    // Everything opened here is released in rec.onstop (or on failure).
    const streams: MediaStream[] = [];
    let audioCtx: AudioContext | null = null;
    const releaseAll = () => {
      streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
      audioCtx?.close();
    };

    try {
      let recordStream: MediaStream;

      if (mode === 'mic') {
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
        streams.push(mic);
        recordStream = mic;
      } else {
        // Meeting audio (the shared tab) ...
        const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        streams.push(display);
        if (display.getAudioTracks().length === 0) {
          releaseAll();
          onError(t('No audio in what you shared. For tab recording, tick "Share tab audio".'));
          return;
        }

        // ... plus this computer's microphone, so your own voice is in the recording too.
        // Echo cancellation keeps the meeting audio from your speakers out of the mic.
        let mic: MediaStream | null = null;
        try {
          mic = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true },
          });
          streams.push(mic);
        } catch {
          onError(t('Microphone not available: recording the meeting audio only, without your voice.'));
        }

        // Mix both into one audio track.
        audioCtx = new AudioContext();
        const mix = audioCtx.createMediaStreamDestination();
        audioCtx.createMediaStreamSource(new MediaStream(display.getAudioTracks())).connect(mix);
        if (mic) audioCtx.createMediaStreamSource(mic).connect(mix);
        recordStream = mix.stream;

        // If the user clicks the browser's "Stop sharing", finish the recording normally.
        display.getVideoTracks()[0]?.addEventListener('ended', () => {
          if (recorder.current?.state === 'recording') recorder.current.stop();
        });
      }

      const rec = new MediaRecorder(new MediaStream(recordStream.getAudioTracks()));
      chunks.current = [];
      rec.ondataavailable = (e) => chunks.current.push(e.data);
      rec.onstop = () => {
        releaseAll();
        const file = new File(chunks.current, `recording-${new Date().toISOString().slice(0, 16)}.webm`, { type: 'audio/webm' });
        onUpload(file, context);
        setRecording(null);
      };
      rec.start();
      recorder.current = rec;
      setRecording(mode);
    } catch (e: any) {
      releaseAll();
      onError(e?.message || t('Could not start recording'));
    }
  };

  const stopRecording = () => recorder.current?.stop();

  return (
    <section className="card p-5">
      <h2 className="mb-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t('New meeting')}</h2>

      <label className="label">{t('What is the meeting about? (optional, improves the transcript and analysis)')}</label>
      <input
        value={context}
        onChange={(e) => setContext(e.target.value)}
        placeholder={t('e.g. HR system requirements review with the client')}
        className="input mb-4"
        dir="auto"
      />

      <div className="flex flex-wrap gap-2">
        <label className={`btn-primary cursor-pointer ${busy ? 'pointer-events-none opacity-50' : ''}`}>
          <Upload className="h-4 w-4" /> {t('Upload audio or video')}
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
            <Square className="h-4 w-4" /> {t('Stop recording')}
          </button>
        ) : (
          <>
            <button disabled={busy} onClick={() => startRecording('mic')} className="btn-secondary">
              <Mic className="h-4 w-4" /> {t('Record mic')}
            </button>
            <button disabled={busy} onClick={() => startRecording('tab')} className="btn-secondary">
              <MonitorSpeaker className="h-4 w-4" /> {t('Record meeting + my mic')}
            </button>
          </>
        )}
      </div>

      {recording && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{t('Recording... press Stop when the meeting ends.')}</p>}
      <p className="mt-3 text-xs text-neutral-400 dark:text-neutral-500">
        {t('Supported: mp3, wav, m4a, ogg, flac, webm, mp4. Large files are compressed automatically (needs ffmpeg).')}
      </p>
    </section>
  );
}
