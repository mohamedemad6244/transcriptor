import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePrefs } from '../app/prefs.jsx';
import { Wing } from '../feathers/Feathers.jsx';
import { ICONS } from './icons.js';

export const cx = (...names) => names.filter(Boolean).join(' ');

// ---------- Icons and small marks
export function Icon({ name, size = 20, accent = 'var(--amber-mark)', className }) {
  const [main, extra] = ICONS[name];
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth={size >= 24 ? 3.6 : 4}
      className={cx('shrink-0', className)}
    >
      <path d={main} />
      {extra && <path d={extra} stroke={accent} />}
    </svg>
  );
}

const TAG = {
  neutral: 'bg-selected text-ink',
  warning: 'bg-warning-bg text-warning',
  danger: 'bg-danger-bg text-danger',
  success: 'bg-success-bg text-success',
};
export function Tag({ kind = 'neutral', icon, children, className }) {
  return (
    <span className={cx('inline-flex w-fit items-center gap-1 rounded-sm px-2 py-0.5 text-sm/[22px] font-semibold', TAG[kind], className)}>
      {icon && <Icon name={icon} size={16} accent="currentColor" />}
      {children}
    </span>
  );
}

export function Avatar({ name, size = 28, className = 'bg-selected' }) {
  const known = name && !/^(متحدث|speaker)\s*\d*$/i.test(name.trim());
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full text-sm font-semibold text-ink',
        known ? className : 'border border-dashed border-line-strong',
      )}
    >
      {known ? name.trim()[0].toUpperCase() : '؟'}
    </span>
  );
}

export const Dot = ({ color }) => (
  <span
    aria-hidden="true"
    className="size-3 shrink-0 rounded-full dark:ring-1 dark:ring-white/40"
    style={{ background: color || 'var(--mist)' }}
  />
);

export function Bar({ value, label, thick }) {
  const n = Math.max(0, Math.min(100, Math.round(value || 0)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={n}
      aria-valuemin="0"
      aria-valuemax="100"
      className={cx('overflow-hidden rounded-full bg-line', thick ? 'h-3' : 'h-2')}
    >
      <div className="flowing h-full rounded-full bg-action transition-[width] duration-200" style={{ width: `${n}%` }} />
    </div>
  );
}

// "Title · date · length" where each part keeps its own direction.
export const Meta = ({ parts, className }) => (
  <span className={cx('block text-sm/[22px] text-muted', className)}>
    {parts.filter(Boolean).map((part, i) => (
      <span key={i}>
        {i > 0 && ' · '}
        <bdi>{part}</bdi>
      </span>
    ))}
  </span>
);

// ---------- Buttons
const KIND = {
  main: 'shine border-action bg-action text-on-action hover:border-action-hover hover:bg-action-hover',
  outline: 'border-line-strong bg-card text-ink hover:bg-selected',
  quiet: 'border-transparent bg-transparent text-link hover:bg-selected',
  danger: 'border-line-strong bg-card text-danger hover:bg-danger-bg',
};
export function Button({ kind = 'outline', icon, size = 'md', to, href, busy, disabled, className, children, ...rest }) {
  const cls = cx(
    'inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border font-display font-semibold whitespace-nowrap no-underline transition-colors duration-100',
    size === 'lg' ? 'h-13 px-5 text-base' : 'h-11 text-[15px]',
    size !== 'lg' && (kind === 'quiet' ? 'px-2' : 'px-5'),
    KIND[kind],
    (busy || disabled) && 'cursor-not-allowed opacity-60',
    className,
  );
  const inside = (
    <>
      {icon && <Icon name={icon} accent={kind === 'main' ? 'var(--on-action-mark)' : undefined} />}
      {children}
    </>
  );
  if (to)
    return (
      <Link to={to} className={cls} {...rest}>
        {inside}
      </Link>
    );
  if (href)
    return (
      <a href={href} className={cls} {...rest}>
        {inside}
      </a>
    );
  return (
    <button type="button" className={cls} disabled={busy || disabled} aria-busy={busy || undefined} {...rest}>
      {inside}
    </button>
  );
}

export const IconButton = ({ icon, label, className, size = 20, ...rest }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={cx(
      'inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted transition-colors duration-100 hover:bg-selected hover:text-ink',
      className,
    )}
    {...rest}
  >
    <Icon name={icon} size={size} />
  </button>
);

// ---------- Forms
const FIELD =
  'w-full rounded-md border border-line-strong bg-card px-3 text-ink placeholder:text-muted disabled:opacity-60 aria-invalid:border-danger';
export function Field({ label, optional, help, error, id, hideLabel, className, children }) {
  const { t } = usePrefs();
  return (
    <div className={cx('flex min-w-0 flex-col gap-1', className)}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'text-sm/[22px] font-semibold'}>
        {label}
        {optional && <span className="font-normal text-muted"> ({t('optional')})</span>}
      </label>
      {children}
      {help && (
        <span id={`${id}-help`} className="text-sm/[22px] text-muted">
          {help}
        </span>
      )}
      <span id={`${id}-error`} aria-live="polite" className="text-sm/[22px] text-danger empty:hidden">
        {error}
      </span>
    </div>
  );
}
const about = (id, help, error) => ({
  id,
  'aria-invalid': !!error || undefined,
  'aria-describedby': [help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(' ') || undefined,
});
export function Input({ label, optional, help, error, hideLabel, size = 'md', className, inputClass, ...rest }) {
  const id = useId();
  return (
    <Field {...{ label, optional, help, error, id, hideLabel, className }}>
      <input {...about(id, help, error)} className={cx(FIELD, size === 'lg' ? 'h-13' : 'h-11', inputClass)} {...rest} />
    </Field>
  );
}
export function TextArea({ label, optional, help, error, hideLabel, className, rows = 4, ...rest }) {
  const id = useId();
  return (
    <Field {...{ label, optional, help, error, id, hideLabel, className }}>
      <textarea {...about(id, help, error)} rows={rows} className={cx(FIELD, 'resize-y py-2.5')} {...rest} />
    </Field>
  );
}
export { default as Select } from './Select.jsx';
export const Checkbox = ({ label, hideLabel, className, ...rest }) => (
  <label className={cx('flex min-h-11 w-fit cursor-pointer items-center gap-3', hideLabel && 'min-w-8', className)}>
    <input type="checkbox" className="size-5 shrink-0 cursor-pointer accent-action disabled:cursor-not-allowed" {...rest} />
    <span className={hideLabel ? 'sr-only' : ''}>{label}</span>
  </label>
);
export const Switch = ({ label, help, ...rest }) => (
  <label className="flex min-h-11 cursor-pointer items-center gap-4">
    <span className="flex-1">
      <b className="block font-semibold">{label}</b>
      {help && <span className="block text-sm/[22px] text-muted">{help}</span>}
    </span>
    <input type="checkbox" role="switch" className="peer sr-only" {...rest} />
    <span
      aria-hidden="true"
      className="relative h-7 w-12 shrink-0 rounded-full bg-line-strong outline-offset-2 transition-colors duration-100 peer-checked:bg-action peer-focus-visible:outline-2 peer-focus-visible:outline-focus peer-disabled:opacity-60 after:absolute after:start-1 after:top-1 after:size-5 after:rounded-full after:bg-card after:transition-all after:duration-100 peer-checked:after:start-6"
    />
  </label>
);
const COLOURS = ['#0b4f4e', '#d98e04', '#3b4fa8', '#b4475a', '#6b7f2a', '#7a4e9c', '#62748e'];
export function ColourPicker({ value, onChange }) {
  const { t } = usePrefs();
  const all = value && !COLOURS.includes(value) ? [value, ...COLOURS] : COLOURS;
  return (
    <fieldset>
      <legend className="mb-1 text-sm/[22px] font-semibold">{t('colour')}</legend>
      <div className="flex flex-wrap gap-1">
        {all.map((c, i) => (
          <label key={c} className="inline-flex size-11 cursor-pointer items-center justify-center">
            <input
              type="radio"
              name="colour"
              checked={value === c}
              onChange={() => onChange(c)}
              className="peer sr-only"
              aria-label={`${t('colour')} ${i + 1}`}
            />
            <span
              className="size-7 rounded-full outline-offset-3 outline-ink peer-checked:outline-2 peer-focus-visible:outline-2"
              style={{ background: c }}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// ---------- Layout
export const Card = ({ as: As = 'section', className, ...rest }) => (
  <As className={cx('glow glass rounded-lg border border-line p-4 sm:p-6', className)} {...rest} />
);
// An icon on a small coloured square.
const TILE = { teal: 'tile', amber: 'tile tile-amber', danger: 'tile tile-danger', blue: 'tile tile-blue', plain: 'bg-selected text-link' };
export const Tile = ({ icon, tone = 'teal', big, className }) => (
  <span
    aria-hidden="true"
    className={cx('inline-flex shrink-0 items-center justify-center rounded-md', big ? 'size-13' : 'size-10', TILE[tone], className)}
  >
    <Icon name={icon} size={big ? 26 : 20} accent={tone === 'plain' ? undefined : 'currentColor'} />
  </span>
);
// A card with a title, a short line and something on the other side.
export const Panel = ({ title, text, icon, tone, side, className, children }) => (
  <Card className={cx('flex min-w-0 flex-col gap-4 sm:p-5', className)}>
    <div className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-2">
      {icon && <Tile icon={icon} tone={tone} />}
      <div className="min-w-0 flex-1 basis-36">
        <H2>{title}</H2>
        {text && <p className="text-sm/[22px] text-muted">{text}</p>}
      </div>
      {side}
    </div>
    {children}
  </Card>
);
export const H1 = ({ as: As = 'h1', className, ...rest }) => (
  <As className={cx('font-display text-2xl/10 font-bold sm:text-[28px]/11', className)} {...rest} />
);
export const H2 = ({ as: As = 'h2', className, ...rest }) => (
  <As className={cx('font-display text-lg/7 font-semibold', className)} {...rest} />
);
export function Page({ title, intro, icon, actions, narrow, hero, children }) {
  useEffect(() => {
    if (title) document.title = `${title} | Dawwin`;
  }, [title]);
  return (
    <div
      className={cx(
        'rise mx-auto flex w-full flex-col gap-6 px-4 py-6 md:px-6 lg:px-10 lg:py-10',
        narrow ? 'max-w-[800px]' : 'max-w-[1280px]',
      )}
    >
      {hero ?? (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            {icon && <Tile icon={icon} big />}
            <div className="min-w-0">
              <H1>
                <bdi>{title}</bdi>
              </H1>
              {intro && <div className="text-muted">{intro}</div>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </div>
  );
}
// Tabs that change what is under them. items: [[id, label], ...]
// Keeps the chosen item visible in a row that scrolls sideways.
export function useShown(value) {
  const row = useRef(null);
  useEffect(() => {
    const on = row.current?.querySelector('[aria-selected=true], [aria-pressed=true], [aria-current=page]');
    if (on && row.current.scrollWidth > row.current.clientWidth) on.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [value]);
  return row;
}
export function Tabs({ items, value, onChange, label }) {
  const row = useShown(value);
  const move = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl' ? -1 : 1;
    const at = items.findIndex(([id]) => id === value);
    const next = (at + step * rtl + items.length) % items.length;
    onChange(items[next][0]);
    e.currentTarget.children[next].focus();
  };
  return (
    <div
      ref={row}
      role="tablist"
      aria-label={label}
      onKeyDown={move}
      className="glass flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border border-line p-1 [scrollbar-width:none]"
    >
      {items.map(([id, text, icon]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={id === value}
          tabIndex={id === value ? 0 : -1}
          onClick={() => onChange(id)}
          className={cx(
            'flex h-10 cursor-pointer items-center gap-2 rounded-full px-4 whitespace-nowrap outline-offset-[-2px] transition-colors duration-150',
            id === value ? 'bg-action font-semibold text-on-action' : 'text-muted hover:bg-selected hover:text-ink',
          )}
        >
          {icon && <Icon name={icon} size={16} accent="currentColor" />}
          {text}
        </button>
      ))}
    </div>
  );
}
// Two or more choices side by side, for filters and language.
export const Segmented = ({ items, value, onChange, label }) => (
  <div
    role="group"
    aria-label={label}
    className="glass flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-full border border-line p-1 [scrollbar-width:none]"
  >
    {items.map(([id, text]) => (
      <button
        key={id}
        type="button"
        aria-pressed={id === value}
        onClick={() => onChange(id)}
        className={cx(
          'h-9 cursor-pointer rounded-full px-3.5 max-md:h-11 whitespace-nowrap outline-offset-[-2px] transition-colors duration-150',
          id === value ? 'bg-selected font-semibold text-link' : 'text-muted hover:text-ink',
        )}
      >
        {text}
      </button>
    ))}
  </div>
);

// ---------- Menu
export function Menu({ trigger, items, align = 'end', up }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (e) => !box.current?.contains(e.target) && setOpen(false);
    const esc = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        box.current?.querySelector('button')?.focus();
      }
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    box.current?.querySelector('[role=menuitem]')?.focus();
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  const arrows = (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const all = [...e.currentTarget.querySelectorAll('[role=menuitem]')];
    all[(all.indexOf(document.activeElement) + step + all.length) % all.length].focus();
  };
  const item =
    'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md px-3 text-start no-underline outline-offset-[-2px] hover:bg-selected';
  return (
    <div ref={box} className="relative">
      {trigger({ onClick: () => setOpen(!open), 'aria-expanded': open, 'aria-haspopup': 'menu' })}
      {open && (
        <div
          role="menu"
          onKeyDown={arrows}
          className={cx(
            'choices absolute z-(--z-menu) flex max-h-[70vh] w-max max-w-[300px] min-w-52 flex-col overflow-y-auto rounded-lg border border-line bg-raised p-2 text-ink shadow-overlay',
            up ? 'bottom-full mb-1' : 'top-full mt-1',
            align === 'end' ? 'end-0' : 'start-0',
          )}
        >
          {items.filter(Boolean).map((x) => {
            const inside = (
              <>
                {x.icon && <Icon name={x.icon} />}
                {x.dot && <Dot color={x.dot} />}
                <span className="flex-1">{x.label}</span>
                {x.on && <Icon name="check" size={16} />}
              </>
            );
            return x.to ? (
              <Link key={x.label} role="menuitem" to={x.to} onClick={() => setOpen(false)} className={cx(item, 'text-ink')}>
                {inside}
              </Link>
            ) : (
              <button
                key={x.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  x.onClick();
                }}
                className={cx(item, x.danger && 'text-danger')}
              >
                {inside}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------- Dialog
export function Dialog({ title, intro, onClose, onSubmit, footer, wide, children }) {
  const { t } = usePrefs();
  const ref = useRef(null);
  useEffect(() => {
    const box = ref.current;
    if (!box.open) box.showModal();
    return () => box.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => e.target === ref.current && onClose()}
      className={cx(
        'm-auto max-h-[92dvh] w-[calc(100%-32px)] overflow-visible rounded-lg border border-line bg-raised p-0 text-ink shadow-overlay backdrop:bg-night/50',
        wide ? 'max-w-[720px]' : 'max-w-[480px]',
      )}
    >
      <form
        noValidate
        className="flex max-h-[92dvh] flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onSubmit?.(e);
        }}
      >
        <div className="flex items-start gap-2 p-4 pb-2 sm:px-6 sm:pt-5">
          <div className="flex-1 pt-1.5">
            <H2>{title}</H2>
            {intro && <p className="text-muted">{intro}</p>}
          </div>
          <IconButton icon="close" label={t('close')} onClick={onClose} />
        </div>
        <div className="flex flex-col gap-4 overflow-y-auto px-4 py-2 sm:px-6">{children}</div>
        <div className="flex flex-wrap justify-end gap-2 p-4 sm:px-6 sm:pb-6">{footer}</div>
      </form>
    </dialog>
  );
}
export function Confirm({ title, text, action, danger, onYes, onClose }) {
  const { t } = usePrefs();
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      title={title}
      onClose={onClose}
      onSubmit={async () => {
        setBusy(true);
        try {
          await onYes();
        } finally {
          setBusy(false);
        }
      }}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" kind={danger ? 'danger' : 'main'} busy={busy}>
            {action}
          </Button>
        </>
      }
    >
      <p>{text}</p>
    </Dialog>
  );
}

// ---------- States
export function Notice({ kind = 'warning', title, children }) {
  return (
    <div role={kind === 'danger' ? 'alert' : undefined} className={cx('rounded-md px-4 py-3', TAG[kind])}>
      {title && <b className="font-semibold">{title}</b>}
      {children && <div>{children}</div>}
    </div>
  );
}
const MARK = {
  warn: 'bg-warning-bg text-warning',
  danger: 'bg-danger-bg text-danger',
  check: 'bg-success-bg text-success',
  neutral: 'bg-selected text-link',
};
export function StateCard({ top, tone = 'neutral', icon = 'warn', title, text, detail, actions, children }) {
  return (
    <Card className="mx-auto flex w-full max-w-[560px] flex-col items-start gap-3">
      <Wing />
      {top ? (
        <div className="hero h-56 w-full">{top}</div>
      ) : (
        <span className={cx('inline-flex size-12 items-center justify-center rounded-md', MARK[tone])}>
          <Icon name={icon} size={24} accent="currentColor" />
        </span>
      )}
      <H2>{title}</H2>
      {text && <p className="text-muted">{text}</p>}
      {detail && (
        <p dir="auto" className="w-full rounded-md bg-bg px-4 py-3 text-sm/[22px] break-words text-muted">
          {detail}
        </p>
      )}
      {children}
      {actions && <div className="mt-2 flex flex-wrap gap-2">{actions}</div>}
    </Card>
  );
}
export const Loading = ({ rows = 3 }) => {
  const { t } = usePrefs();
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">{t('loading')}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-24 loading-box rounded-lg border border-line bg-card" />
      ))}
    </div>
  );
};
export function Problem({ error, retry }) {
  const { t } = usePrefs();
  if (error.status === 403) return <StateCard title={t('noAccess')} text={t('noAccessText')} />;
  if (error.status === 404)
    return <StateCard icon="ask" title={t('notFound')} text={t('notFoundText')} actions={<Button to="/today">{t('goHome')}</Button>} />;
  return (
    <StateCard
      tone="danger"
      title={t(error.status ? 'loadFailed' : 'offline')}
      text={t(error.status ? 'loadFailedText' : 'offlineText')}
      detail={error.status ? error.message : ''}
      actions={
        retry && (
          <Button kind="main" onClick={() => retry()}>
            {t('tryAgain')}
          </Button>
        )
      }
    />
  );
}
// Loading, error, empty, ready. `load` comes from useLoad.
export function Load({ load, rows, empty, isEmpty, children }) {
  if (load.data === undefined) return load.error ? <Problem error={load.error} retry={load.reload} /> : <Loading rows={rows} />;
  return (
    <>
      {load.error && <Problem error={load.error} retry={load.reload} />}
      {isEmpty?.(load.data) ? empty : children(load.data)}
    </>
  );
}
