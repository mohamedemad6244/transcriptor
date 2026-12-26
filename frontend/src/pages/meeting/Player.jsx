import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { api } from '../../api/index.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useToast } from '../../app/toast.jsx';
import { cx } from '../../ui/index.jsx';
import { clock } from './parts.jsx';

const SPEEDS = [1, 1.25, 1.5, 2, 0.75];

// The recording is downloaded the first time someone presses play, with the sign in token in the header and not in the link.
export default function Player({ ref, meeting: m, start, onTime, marks = [] }) {
  const { t } = usePrefs();
  const toast = useToast();
  const media = useRef(null);
  const [src, setSrc] = useState('');
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [at, setAt] = useState(start || 0);
  const next = useRef(start || 0);
  const length = m.duration || 0;

  useEffect(() => () => src && URL.revokeObjectURL(src), [src]);
  const get = async () => {
    setLoading(true);
    try {
      setSrc(URL.createObjectURL(await api.media(m.id)));
    } catch (error) {
      setLoading(false);
      toast.fail(error);
    }
  };
  const move = (s) => {
    next.current = s;
    setAt(s);
    onTime(s);
    if (media.current) media.current.currentTime = s;
  };
  const toggle = () => {
    if (!src) return loading || get();
    if (media.current.paused) media.current.play();
    else media.current.pause();
  };
  useImperativeHandle(ref, () => ({
    playAt: (s) => {
      move(s);
      if (!src) loading || get();
      else media.current.play();
    },
  }));
  const Media = m.has_video ? 'video' : 'audio';

  return (
    <div className="sticky bottom-[calc(76px+env(safe-area-inset-bottom))] z-(--z-sticky) border-t border-line bg-raised md:bottom-0">
      {src && (
        <Media
          ref={media}
          src={src}
          playsInline
          className={
            m.has_video
              ? cx(
                  'absolute end-4 bottom-full mb-3 max-h-56 max-w-[min(380px,calc(100%-32px))] rounded-lg bg-night shadow-overlay',
                  !playing && 'hidden',
                )
              : 'hidden'
          }
          onLoadedMetadata={(e) => {
            setLoading(false);
            e.target.playbackRate = speed;
            e.target.currentTime = next.current;
            e.target.play();
          }}
          onError={() => {
            setLoading(false);
            setSrc('');
            toast.fail(new Error(t('cannotPlay')));
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(e) => {
            setAt(e.target.currentTime);
            onTime(e.target.currentTime);
          }}
        />
      )}
      <div dir="ltr" className="flex items-center gap-3 px-4 py-2.5 lg:gap-4 lg:px-8">
        <button
          type="button"
          onClick={toggle}
          aria-label={t(playing ? 'pause' : 'play')}
          aria-busy={loading}
          className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-action text-on-action hover:bg-action-hover"
        >
          {loading ? (
            <span className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
          ) : (
            <svg aria-hidden="true" width="14" height="16" viewBox="0 0 14 16">
              <path d={playing ? 'M1 0H5V16H1ZM9 0H13V16H9Z' : 'M1 0L14 8L1 16Z'} fill="currentColor" />
            </svg>
          )}
        </button>
        <span className="min-w-11 text-sm font-semibold tabular-nums">{clock(at)}</span>
        <div className="relative min-w-0 flex-1">
          <input
            type="range"
            min="0"
            max={Math.max(1, Math.floor(length))}
            value={Math.floor(at)}
            onChange={(e) => move(+e.target.value)}
            aria-label={t('position')}
            aria-valuetext={clock(at)}
            className="block h-11 w-full cursor-pointer accent-action"
          />
          {/* Where each task was said. The same moments are also on the tasks, so these are only a shortcut. */}
          {length > 0 &&
            marks.map((x, i) => (
              <button
                key={i}
                type="button"
                tabIndex={-1}
                aria-hidden="true"
                title={`${clock(x.at)}  ${x.name}`}
                onClick={() => move(x.at)}
                style={{ left: `calc(8px + (100% - 16px) * ${Math.min(1, x.at / length)})` }}
                className="absolute top-1 h-3 w-1.5 -translate-x-1/2 cursor-pointer rounded-full bg-amber hover:h-4 max-sm:hidden"
              />
            ))}
        </div>
        <span className="text-sm text-muted tabular-nums">{clock(length)}</span>
        <button
          type="button"
          aria-label={t('speed', { n: speed })}
          onClick={() => {
            const x = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
            setSpeed(x);
            if (media.current) media.current.playbackRate = x;
          }}
          className="h-11 min-w-14 cursor-pointer rounded-md border border-line-strong font-semibold hover:bg-selected max-sm:hidden"
        >
          {speed}×
        </button>
      </div>
    </div>
  );
}
