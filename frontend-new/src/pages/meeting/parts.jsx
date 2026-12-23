import { usePrefs } from '../../app/prefs.jsx';
import { Avatar, cx, Icon } from '../../ui/index.jsx';

export const clock = (s) => {
  const n = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(n / 3600);
  const rest = `${String(Math.floor((n % 3600) / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
  return h ? `${h}:${rest}` : rest;
};

// The time of a line. Pressing it plays that moment.
export function Moment({ time, onPlay, className }) {
  const { t } = usePrefs();
  if (!time) return null;
  return (
    <button
      type="button"
      dir="ltr"
      onClick={() => onPlay(time)}
      aria-label={t('playFrom', { time })}
      className={cx(
        'relative inline-flex h-7 cursor-pointer items-center gap-1 rounded-sm text-sm font-semibold text-link after:absolute after:-inset-x-2 after:-inset-y-2 hover:underline',
        className,
      )}
    >
      <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10">
        <path d="M1 0L10 5L1 10Z" fill="currentColor" />
      </svg>
      {time}
    </button>
  );
}

export function List({ items, icon = 'check' }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((x, i) => (
        <li key={i} className="flex gap-2.5">
          <span className={cx('flex h-6.5 shrink-0 items-center', icon === 'warn' ? 'text-warning' : 'text-link')}>
            <Icon name={icon} size={16} accent="currentColor" />
          </span>
          <span dir="auto" className="min-w-0">
            {x}
          </span>
        </li>
      ))}
    </ul>
  );
}

// A quote from a recording that an answer is based on.
export function Source({ source: s, onPlay, children }) {
  return (
    <div className="flex flex-col gap-1 rounded-md border border-line bg-card p-3">
      <div className="flex items-center gap-2">
        <Avatar name={s.speaker} />
        {s.speaker && (
          <b className="text-sm">
            <bdi>{s.speaker}</bdi>
          </b>
        )}
        {onPlay ? (
          <Moment time={s.time || clock(s.start)} onPlay={() => onPlay(s.start)} />
        ) : (
          <span dir="ltr" className="text-sm font-semibold text-muted">
            {s.time || clock(s.start)}
          </span>
        )}
      </div>
      <p dir="auto">«{s.text}»</p>
      {children}
    </div>
  );
}
