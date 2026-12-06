import PageArtwork from '../ui/PageArtwork';
import React, { useMemo, useState } from 'react';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { apiService } from '../../services/api';
import { useI18n } from '../../i18n';
import { Segment } from '../../types';
import { formatTime } from '../../utils/time';

interface PlayerPanelProps {
  media: React.RefObject<HTMLVideoElement | null>;
  meetingId: string;
  hasVideo: boolean;
  duration?: number | null;
  segments: Segment[];
  currentTime: number;
  onTimeUpdate: (seconds: number) => void;
}

// Bar height shows transcribed speech density. Computing it from segment times
// avoids downloading and decoding a second copy of a potentially large recording.
function speechTimeline(segments: Segment[], duration: number) {
  const bins = Array<number>(144).fill(0);
  if (!duration) return bins;
  const step = duration / bins.length;
  for (const segment of segments) {
    const span = segment.end - segment.start;
    if (span <= 0) continue;
    const density = segment.text.length / span;
    const first = Math.max(0, Math.floor(segment.start / step));
    const last = Math.min(bins.length - 1, Math.floor(segment.end / step));
    for (let i = first; i <= last; i++) {
      const overlap = Math.min(segment.end, (i + 1) * step) - Math.max(segment.start, i * step);
      bins[i] += density * overlap / step;
    }
  }
  const peak = Math.max(1, ...bins);
  return bins.map(value => Math.min(1, value / peak));
}

export default function PlayerPanel({ media, meetingId, hasVideo, duration, segments, currentTime, onTimeUpdate }: PlayerPanelProps) {
  const { t } = useI18n();
  const [measured, setMeasured] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [rate, setRate] = useState(1);
  const [error, setError] = useState(false);
  const length = measured || duration || segments.at(-1)?.end || 0;
  const bars = useMemo(() => speechTimeline(segments, length), [segments, length]);
  const toggle = () => {
    const el = media.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => setError(true));
    else el.pause();
  };
  return (
    <section className="recording-panel" data-playing={playing} aria-label={t('Meeting recording')}>
        <PageArtwork variant="recording" />
      <div className="workspace-kicker flex items-center gap-2 text-blue-200">
        <span className="recording-mark" aria-hidden="true"><i /><i /><i /><i /></span>{t('Meeting recording')}
      </div>
      <video ref={media} src={apiService.mediaUrl(meetingId)} controls={hasVideo} playsInline preload="metadata"
        className={hasVideo ? 'mt-3 max-h-72 w-full rounded-lg bg-black' : 'hidden'}
        onDurationChange={e => { const d = e.currentTarget.duration; if (Number.isFinite(d)) setMeasured(d); }}
        onPlay={() => { setPlaying(true); setError(false); }} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
        onVolumeChange={e => { setMuted(e.currentTarget.muted); setVolume(e.currentTarget.volume); }} onRateChange={e => setRate(e.currentTarget.playbackRate)}
        onError={() => setError(true)} onTimeUpdate={e => onTimeUpdate(e.currentTarget.currentTime)} />
      <div className="mt-2 flex items-center gap-2 sm:gap-4">
        <button onClick={toggle} aria-label={t(playing ? 'Pause' : 'Play')} className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-600 text-white hover:bg-blue-500">
          {playing ? <Pause size={17} /> : <Play size={17} />}
        </button>
        <div dir="ltr" className="timeline-track relative flex h-10 min-w-0 flex-1 items-center gap-[min(.3%,2px)] overflow-hidden">
          {bars.map((height,i) => <i key={i} aria-hidden="true" className={i / bars.length <= currentTime / (length || 1) ? 'flex-1 rounded bg-blue-300' : 'flex-1 rounded bg-blue-200/65'} style={{height: 4 + height * 30}} />)}
          <input className="timeline-range" type="range" min={0} max={length} step="any" value={Math.min(currentTime,length)} disabled={!length}
            aria-label={t('Recording position')} aria-valuetext={formatTime(currentTime)}
            onChange={e => { if (media.current) media.current.currentTime = Number(e.target.value); }} />
        </div>
        <span dir="ltr" className="shrink-0 font-mono text-xs font-bold">{formatTime(currentTime)} / {formatTime(length)}</span>
        <button aria-label={t('Playback speed')} title={t('Playback speed')} className="rounded-md border border-blue-200/40 px-2 py-1 text-xs font-bold" onClick={() => {
          if (media.current) { const rates = [1, 1.25, 1.5, 2, 0.75]; media.current.playbackRate = rates[(rates.indexOf(rate) + 1) % rates.length]; }
        }}>{rate}×</button>
        <button aria-label={t(muted ? 'Unmute' : 'Mute')} onClick={() => { if (media.current) media.current.muted = !muted; }}>
          {muted || volume === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
        </button>
        <input type="range" min="0" max="1" step=".05" value={muted ? 0 : volume} aria-label={t('Volume')}
          className="hidden w-14 accent-blue-400 md:block"
          onChange={e => { if (media.current) { media.current.muted = false; media.current.volume = Number(e.target.value); } }} />
      </div>
      {error && <p role="status" className="mt-2 text-xs text-blue-100">{t('Recording could not be played.')}</p>}
    </section>
  );
}
