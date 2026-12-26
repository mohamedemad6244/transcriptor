import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { usePrefs } from '../app/prefs.jsx';
import { cx, Dot, Field, Icon } from './index.jsx';

const simple = (x) => String(x ?? '').toLowerCase();

// A list to choose one thing from. options: [[value, text, { dot, note }], ...]
// onChange gets { target: { value } }, like a normal field. "pill" is the small shape for filters.
export default function Select({
  label,
  optional,
  help,
  error,
  hideLabel,
  missing,
  className,
  options,
  value,
  onChange,
  disabled,
  pill,
  icon,
}) {
  const { t } = usePrefs();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState('');
  const [at, setAt] = useState(0);
  const button = useRef(null);
  const panel = useRef(null);
  const list = useRef(null);
  const typed = useRef({ text: '', at: 0 });
  const now = options.find(([v]) => String(v ?? '') === String(value ?? ''));
  const long = options.length > 7;
  const shown = words ? options.filter(([, text, more]) => simple(`${text} ${more?.note ?? ''}`).includes(simple(words))) : options;

  const show = () => {
    if (disabled) return;
    setWords('');
    setAt(Math.max(0, options.indexOf(now)));
    setOpen(true);
  };
  const hide = (back = true) => {
    setOpen(false);
    if (back) button.current?.focus({ preventScroll: true });
  };
  const choose = (option) => {
    hide();
    if (option && String(option[0] ?? '') !== String(value ?? '')) onChange({ target: { value: String(option[0] ?? '') } });
  };

  // The list is shown above everything, also above dialogs, so it is placed by hand next to its button.
  useLayoutEffect(() => {
    if (!open) return;
    const box = panel.current;
    box.showPopover?.();
    const place = () => {
      const r = button.current.getBoundingClientRect(),
        width = Math.min(innerWidth - 16, Math.max(r.width, 232)),
        rtl = getComputedStyle(button.current).direction === 'rtl',
        below = innerHeight - r.bottom - 14,
        up = below < 260 && r.top > below;
      box.style.width = `${width}px`;
      box.style.maxHeight = `${Math.min(360, up ? r.top - 14 : below)}px`;
      box.style.left = `${Math.max(8, Math.min(innerWidth - width - 8, rtl ? r.right - width : r.left))}px`;
      box.style.top = up ? 'auto' : `${r.bottom + 6}px`;
      box.style.bottom = up ? `${innerHeight - r.top + 6}px` : 'auto';
    };
    place();
    (box.querySelector('input') ?? list.current).focus({ preventScroll: true });
    const away = (e) => !box.contains(e.target) && !button.current.contains(e.target) && hide(false);
    addEventListener('pointerdown', away, true);
    addEventListener('scroll', place, true);
    addEventListener('resize', place);
    return () => {
      removeEventListener('pointerdown', away, true);
      removeEventListener('scroll', place, true);
      removeEventListener('resize', place);
    };
  }, [open]);
  useEffect(() => {
    if (open) list.current?.children[at]?.scrollIntoView({ block: 'nearest' });
  }, [open, at]);

  const keys = (e) => {
    const last = shown.length - 1;
    const go = { ArrowDown: Math.min(last, at + 1), ArrowUp: Math.max(0, at - 1), Home: 0, End: last }[e.key];
    if (go !== undefined && !(words && (e.key === 'Home' || e.key === 'End'))) setAt(go);
    else if (e.key === 'Enter' || (e.key === ' ' && !long)) choose(shown[at]);
    else if (e.key === 'Escape') hide();
    else if (e.key === 'Tab') return hide();
    else {
      // Without a search field, letters jump to the first match.
      if (!long && e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        const x = typed.current;
        x.text = Date.now() - x.at < 700 ? x.text + e.key : e.key;
        x.at = Date.now();
        const hit = shown.findIndex(([, text]) => simple(text).startsWith(simple(x.text)));
        if (hit >= 0) setAt(hit);
      }
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  };

  const chosen = (
    <>
      {now?.[2]?.dot && <Dot color={now[2].dot} />}
      <span className="min-w-0 flex-1 truncate text-start">
        <bdi>{now?.[1] ?? ''}</bdi>
      </span>
    </>
  );
  const field = (
    <div className="relative min-w-0">
      <button
        ref={button}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-label={pill ? label : undefined}
        aria-invalid={!!error || undefined}
        aria-describedby={[help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(' ') || undefined}
        disabled={disabled}
        data-value={value ?? ''}
        onClick={() => (open ? hide() : show())}
        onKeyDown={(e) => {
          if (open || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
          e.preventDefault();
          show();
        }}
        className={cx(
          'flex w-full cursor-pointer items-center gap-2 border transition-colors duration-100 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-danger',
          pill
            ? cx(
                'h-11 rounded-full px-4 text-sm',
                value && now !== options[0] ? 'border-action bg-selected font-semibold' : 'border-line bg-card/80 hover:border-line-strong',
              )
            : cx(
                'h-11 rounded-md bg-card px-3 hover:border-action aria-expanded:border-action',
                missing ? 'border-2 border-amber font-semibold text-warning' : 'border-line-strong',
              ),
        )}
      >
        {icon && <Icon name={icon} size={16} className="text-link" />}
        {pill && !value ? <span className="flex-1 truncate text-start">{label}</span> : chosen}
        <Icon name="down" size={16} className={cx('text-muted transition-transform duration-150', open && 'rotate-180')} />
      </button>
      {open && (
        <div
          ref={panel}
          popover="manual"
          onKeyDown={keys}
          className="choices fixed inset-auto m-0 flex flex-col overflow-hidden rounded-lg border border-line bg-raised p-0 text-ink shadow-overlay"
        >
          {long && (
            <div className="border-b border-line p-2">
              <input
                type="text"
                aria-label={t('search')}
                placeholder={t('search')}
                aria-controls={`${id}-list`}
                aria-activedescendant={shown[at] ? `${id}-${at}` : undefined}
                value={words}
                onChange={(e) => {
                  setWords(e.target.value);
                  setAt(0);
                }}
                dir="auto"
                className="h-10 w-full rounded-md bg-bg px-3 text-ink outline-none placeholder:text-muted"
              />
            </div>
          )}
          <ul
            ref={list}
            id={`${id}-list`}
            role="listbox"
            tabIndex={-1}
            aria-label={typeof label === 'string' ? label : undefined}
            aria-activedescendant={shown[at] ? `${id}-${at}` : undefined}
            className="min-h-0 flex-1 overflow-y-auto p-1.5 outline-none"
          >
            {shown.map((option, i) => {
              const [v, text, more] = option;
              const on = option === now;
              return (
                <li
                  key={v ?? ''}
                  id={`${id}-${i}`}
                  role="option"
                  aria-selected={on}
                  data-value={v ?? ''}
                  onClick={() => choose(option)}
                  onPointerMove={() => i !== at && setAt(i)}
                  className={cx(
                    'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-3 py-1.5',
                    i === at && 'bg-selected',
                    on && 'font-semibold',
                  )}
                >
                  {more?.dot && <Dot color={more.dot} />}
                  <span className="min-w-0 flex-1">
                    <bdi>{text}</bdi>
                    {more?.note && <span className="block text-sm/5 font-normal text-muted">{more.note}</span>}
                  </span>
                  {on && <Icon name="check" size={16} className="text-link" />}
                </li>
              );
            })}
            {!shown.length && <li className="px-3 py-2 text-muted">{t('noMatches')}</li>}
          </ul>
        </div>
      )}
    </div>
  );
  return pill ? (
    <div className={cx('min-w-32', className)}>{field}</div>
  ) : (
    <Field {...{ label, optional, help, error, id, hideLabel, className }}>{field}</Field>
  );
}
