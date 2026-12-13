import React, { useRef, useState } from 'react';
import { FileAudio, Mic, MonitorSpeaker, Square, UploadCloud } from 'lucide-react';
import { useI18n } from '../../i18n';
import OnlineMeetingPanel from './OnlineMeetingPanel';
import CloudMeetings, { CloudProps } from './CloudMeetings';

interface UploadCardProps {
  openCloud?: boolean;
  cloud?: CloudProps;
  busy: boolean;
  onUpload: (file: File, context: string) => void;
  onError: (message: string) => void;
  /** Tells the parent when a recording starts/stops (a modal must not close mid-recording). */
  onRecordingChange?: (recording: boolean) => void;
  /** Extra fields shown under the topic (e.g. the project picker). */
  children?: React.ReactNode;
}

type RecordMode = 'mic' | 'tab';

export default function UploadCard({ busy, onUpload, onError, onRecordingChange, children, cloud, openCloud }: UploadCardProps) {
  const { t } = useI18n();
  const [context, setContext] = useState('');
  const [online, setOnline] = useState(false);
  const [imports, setImports] = useState(Boolean(openCloud));
  const [recording, setRecording] = useState<RecordMode | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const [dragging, setDragging] = useState(false);

  const markRecording = (mode: RecordMode | null) => {
    setRecording(mode);
    onRecordingChange?.(mode !== null);
  };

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
        markRecording(null);
      };
      rec.start();
      recorder.current = rec;
      markRecording(mode);
    } catch (e: any) {
      releaseAll();
      onError(e?.message || t('Could not start recording'));
    }
  };

  const stopRecording = () => recorder.current?.stop();

  const pickFile = (file: File | undefined) => {
    if (!file || busy) return;
    const ok = file.type.startsWith('audio/') || file.type.startsWith('video/') || /\.(mp3|wav|m4a|ogg|flac|webm|mp4|aac|opus)$/i.test(file.name);
    if (!ok) {
      onError(t('That file type is not supported.'));
      return;
    }
    onUpload(file, context);
  };

  return (
    <div>
      <label className="label">{t('What is the meeting about? (optional, improves the transcript and analysis)')}</label>
      <input
        value={context}
        onChange={(e) => setContext(e.target.value)}
        placeholder={t('e.g. HR system requirements review with the client')}
        className="input mb-4"
        dir="auto"
      />

      {children}

      {!recording && <div className="mb-3 flex gap-2">
        {[false, true].map(mode => (
          <button type="button" key={String(mode)} disabled={busy} aria-pressed={!imports && online === mode}
            className={`flex-1 justify-center ${!imports && online === mode ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {setImports(false); setOnline(mode);}}>
            {mode ? t('Online meeting') : t('Upload or record')}
          </button>
        ))}
        {cloud && <button type="button" disabled={busy} aria-pressed={imports}
          className={`flex-1 justify-center ${imports ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setImports(true)}>{t('Cloud import')}</button>}
      </div>}
      {imports && cloud ? <CloudMeetings {...cloud} context={context} /> : <>
      {online ? (!recording && <OnlineMeetingPanel />) : <>
      <label
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); pickFile(e.dataTransfer.files?.[0]); }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
          dragging
            ? 'border-blue-500 bg-blue-50 dark:bg-blue-500/10'
            : 'border-neutral-300 hover:border-blue-400 hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800/50'
        } ${busy || recording ? 'pointer-events-none opacity-50' : ''}`}
      >
        <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300">
          <UploadCloud className="h-5 w-5" />
        </span>
        <span className="text-sm font-medium text-neutral-800 dark:text-neutral-200">{t('Drop a recording here, or click to choose')}</span>
        <span className="mt-1 text-xs text-neutral-400 dark:text-neutral-500">
          {t('Supported: mp3, wav, m4a, ogg, flac, webm, mp4. Large files are compressed automatically (needs ffmpeg).')}
        </span>
        <input
          type="file"
          accept="audio/*,video/mp4,video/webm"
          className="hidden"
          onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ''; }}
        />
      </label>

      <div className="my-4 flex items-center gap-3 text-xs text-neutral-400">
        <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
        {t('or record now')}
        <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
      </div>
      </>}

      <div className="grid gap-2 sm:grid-cols-2">
        {recording ? (
          <button onClick={stopRecording} className="btn-danger sm:col-span-2">
            <Square className="h-4 w-4" /> {t('Stop recording')}
          </button>
        ) : (
          <>
            <button disabled={busy} onClick={() => startRecording('tab')} className="btn-secondary justify-center">
              <MonitorSpeaker className="h-4 w-4" /> {t('Record meeting + my mic')}
            </button>
            <button disabled={busy} onClick={() => startRecording('mic')} className="btn-secondary justify-center">
              <Mic className="h-4 w-4" /> {t('Record mic')}
            </button>
          </>
        )}
      </div>

      {recording && (
        <p className="mt-3 flex items-center gap-2 text-sm text-red-600 dark:text-red-400">
          <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" />
          {t('Recording... press Stop when the meeting ends.')}
        </p>
      )}
      {busy && (
        <p className="mt-3 flex items-center gap-2 text-sm text-blue-600 dark:text-blue-400">
          <FileAudio className="h-4 w-4 animate-pulse" /> {t('Uploading file...')}
        </p>
      )}
      </>}
    </div>
  );
}
