import { useEffect, useRef, useState } from 'react';
import { usePrefs } from '../app/prefs.jsx';
import { useToast } from '../app/toast.jsx';
import { Flock } from '../feathers/Feathers.jsx';
import { cx, Icon } from '../ui/index.jsx';
import { Source } from './meeting/parts.jsx';

// A conversation. messages: [{ role: 'user' | 'assistant', text, sources, note }]. waiting is the question being answered now.
export function Messages({ messages, waiting, onPlay, linkOf, next = [], onAsk }) {
  const { t } = usePrefs();
  const end = useRef(null);
  const count = useRef(messages.length);
  useEffect(() => {
    if (messages.length !== count.current || waiting) end.current?.scrollIntoView({ block: 'nearest' });
    count.current = messages.length;
  }, [messages.length, waiting]);
  return (
    <div className="flex flex-col gap-5" aria-live="polite">
      {messages.map((c, i) =>
        c.role === 'user' ? (
          <Mine key={i}>{c.text}</Mine>
        ) : (
          <Answer key={i} message={c} onPlay={onPlay} linkOf={linkOf} fresh={i === messages.length - 1} />
        ),
      )}
      {waiting && (
        <>
          <Mine>{waiting}</Mine>
          <div className="say flex flex-col gap-2" role="status">
            <div className="hero h-32 w-full max-w-[420px]">
              <Flock scene="write" />
            </div>
            <span className="text-muted">{t('looking')}</span>
          </div>
        </>
      )}
      {!waiting && messages.at(-1)?.role === 'assistant' && next.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {next.map((q) => (
            <Idea key={q} small onClick={() => onAsk(q)}>
              {q}
            </Idea>
          ))}
        </div>
      )}
      <span ref={end} />
    </div>
  );
}
const Mine = ({ children }) => (
  <p dir="auto" className="say max-w-[80%] self-end rounded-lg rounded-ee-sm bg-action px-4 py-2.5 text-on-action">
    {children}
  </p>
);

function Answer({ message: c, onPlay, linkOf }) {
  const { t, number } = usePrefs();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const n = c.sources?.length ?? 0;
  return (
    <div className="say flex max-w-[92%] items-start gap-3 self-start">
      <span aria-hidden="true" className="tile inline-flex size-9 shrink-0 items-center justify-center rounded-full">
        <img src="/brand/symbol-white.svg" alt="" className="h-5" />
      </span>
      <div className="glass flex min-w-0 flex-col gap-3 rounded-lg rounded-ss-sm border border-line px-4 py-3">
        <p dir="auto" className="text-base/7 whitespace-pre-line text-pretty">
          {c.text}
        </p>
        <div className="-mx-2 flex flex-wrap items-center gap-1 text-sm">
          {n > 0 && (
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 font-semibold text-link hover:bg-selected"
            >
              <Icon name="meetings" size={16} />
              {t('sources')} {number(n)}
              <Icon name="down" size={14} className={cx('transition-transform', open && 'rotate-180')} />
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              navigator.clipboard.writeText(c.text).then(
                () => toast.done(t('copied')),
                () => toast.fail(new Error(t('copyFailed'))),
              )
            }
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-muted hover:bg-selected hover:text-ink"
          >
            <Icon name="copy" size={16} />
            {t('copy')}
          </button>
          {c.note && <span className="px-2 text-muted">{c.note}</span>}
        </div>
        {open && (
          <div className="flex flex-col gap-2">
            {c.sources.map((s, i) => (
              <Source key={i} source={s} onPlay={onPlay}>
                {linkOf?.(s)}
              </Source>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// A ready question.
export const Idea = ({ icon, small, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    className={cx(
      'cursor-pointer border border-line text-start transition-colors duration-150 hover:border-action hover:bg-selected',
      small ? 'min-h-10 rounded-full bg-card/70 px-4 py-1.5 text-sm' : 'glow glass flex min-h-16 items-center gap-3 rounded-lg px-4 py-3',
    )}
  >
    {icon && (
      <span className="text-link">
        <Icon name={icon} />
      </span>
    )}
    <span dir="auto" className="min-w-0 flex-1">
      {children}
    </span>
  </button>
);

// Where the question is written. Enter sends it, Shift and Enter makes a new line.
export function Composer({ value, onChange, onSend, busy, placeholder, children, autoFocus }) {
  const { t } = usePrefs();
  const field = useRef(null);
  useEffect(() => {
    const el = field.current;
    el.style.height = 'auto';
    el.style.height = `${Math.min(160, el.scrollHeight)}px`;
  }, [value]);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSend(value);
      }}
      className="flex flex-col gap-2 rounded-lg border border-line-strong bg-raised p-2 shadow-overlay focus-within:border-action"
    >
      <div className="flex items-end gap-2">
        <textarea
          ref={field}
          rows={1}
          aria-label={t('question')}
          placeholder={placeholder}
          value={value}
          autoFocus={autoFocus}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            onSend(value);
          }}
          dir="auto"
          className="min-h-11 min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-base/7 outline-none placeholder:text-muted"
        />
        <button
          type="submit"
          aria-label={t('askGo')}
          disabled={busy || !value.trim()}
          className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-action text-on-action hover:bg-action-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Icon name="back" accent="currentColor" className="-rotate-90" />
        </button>
      </div>
      {children}
    </form>
  );
}
