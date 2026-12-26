import { Link } from 'react-router-dom';
import { colourOf, STATE_NAMES, STATES } from '../app/insight.js';
import { usePrefs } from '../app/prefs.jsx';
import { cx } from './index.jsx';

// Colours were checked for colour blindness on both themes. Every colour also has its name and number next to it.
const Tip = ({ children }) => (
  <span className="pointer-events-none absolute bottom-full left-1/2 z-1 mb-1.5 hidden -translate-x-1/2 rounded-md bg-night px-2.5 py-1 text-sm whitespace-nowrap text-white shadow-overlay group-hover:block group-focus-visible:block">
    {children}
  </span>
);

// A ring from 0 to 100 with something in the middle.
export function Ring({ value, size = 56, width = 6, colour = 'var(--s-ready)', label, children }) {
  const r = (size - width) / 2,
    all = 2 * Math.PI * r,
    n = Math.max(0, Math.min(100, value || 0));
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={label}
    >
      <svg aria-hidden="true" width={size} height={size} className="absolute -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={width} />
        {n > 0 && (
          <circle
            className="draw"
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={colour}
            strokeWidth={width}
            strokeLinecap="round"
            strokeDasharray={`${(all * n) / 100} ${all}`}
          />
        )}
      </svg>
      <span className="relative font-display text-sm font-bold">{children}</span>
    </span>
  );
}

// Parts of a whole. parts: [{ key, name, value, colour, to }]
export function Donut({ parts, total, name, size = 148 }) {
  const { number } = usePrefs();
  const sum = parts.reduce((s, p) => s + p.value, 0),
    w = 18,
    r = (size - w) / 2,
    all = 2 * Math.PI * r,
    some = parts.filter((p) => p.value),
    gap = some.length > 1 ? 3 : 0;
  let at = 0;
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
      <span className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
        <svg aria-hidden="true" width={size} height={size} className="absolute -rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={w} opacity=".5" />
          {some.map((p) => {
            const len = (p.value / sum) * all,
              start = at;
            at += len;
            return (
              <circle
                key={p.key}
                className="draw"
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={p.colour}
                strokeWidth={w}
                strokeDasharray={`${Math.max(2, len - gap)} ${all}`}
                strokeDashoffset={-start}
              />
            );
          })}
        </svg>
        <span className="relative flex flex-col items-center">
          <b className="font-display text-3xl/9 font-bold">{number(total ?? sum)}</b>
          <span className="text-sm/5 text-muted">{name}</span>
        </span>
      </span>
      <Legend parts={parts} />
    </div>
  );
}
export function Legend({ parts }) {
  const { number } = usePrefs();
  return (
    <ul className="min-w-40 flex-1">
      {parts.map((p) => {
        const row = (
          <>
            <span aria-hidden="true" className="size-3 shrink-0 rounded-sm" style={{ background: p.colour }} />
            <span className="flex-1">{p.name}</span>
            <b className="tabular-nums">{number(p.value)}</b>
          </>
        );
        const cls = 'flex min-h-9 items-center gap-2.5 max-md:min-h-11 rounded-md px-2 text-ink no-underline';
        return (
          <li key={p.key} className={cx(!p.value && 'opacity-55')}>
            {p.to && p.value ? (
              <Link to={p.to} className={cx(cls, 'hover:bg-selected')}>
                {row}
              </Link>
            ) : (
              <span className={cls}>{row}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
export const useStateParts = () => {
  const { t } = usePrefs();
  return (h, { link, hideDone } = {}) =>
    STATES.filter((s) => !hideDone || s !== 'done').map((s) => ({
      key: s,
      name: t(STATE_NAMES[s]),
      value: h[s],
      colour: colourOf(s),
      to: link?.(s),
    }));
};

// One thin bar made of the task states.
export function HealthBar({ health, className, tall }) {
  const { number } = usePrefs();
  const parts = useStateParts()(health).filter((p) => p.value);
  return (
    <div
      role="img"
      aria-label={parts.map((p) => `${p.name}: ${number(p.value)}`).join(', ')}
      className={cx('flex w-full gap-0.5', tall ? 'h-3.5' : 'h-2', className)}
    >
      {parts.map((p) => (
        <span
          key={p.key}
          title={`${p.name}: ${p.value}`}
          className="grow-in rounded-sm"
          style={{ flexGrow: p.value, flexBasis: 0, background: p.colour }}
        />
      ))}
      {!parts.length && <span className="flex-1 rounded-sm bg-line" />}
    </div>
  );
}

// People and their open tasks. rows: [{ name, health, to }]
export function PeopleBars({ rows }) {
  const { number } = usePrefs();
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <ul className="flex flex-col gap-1">
      {rows.map((r) => {
        const inside = (
          <>
            <span className="w-28 shrink-0 truncate sm:w-36">
              <bdi>{r.name}</bdi>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block" style={{ width: `${Math.max(6, (r.total / max) * 100)}%` }}>
                <HealthBar health={r.health} tall />
              </span>
            </span>
            <b className="w-7 text-end tabular-nums">{number(r.total)}</b>
          </>
        );
        const cls = 'flex min-h-11 items-center gap-3 rounded-md px-2 text-ink no-underline';
        return (
          <li key={r.name}>
            {r.to ? (
              <Link to={r.to} className={cx(cls, 'hover:bg-selected')}>
                {inside}
              </Link>
            ) : (
              <span className={cls}>{inside}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// Columns over time. data: [{ name, title, value }]
export function Columns({ data, label, height = 148, show = (n) => n }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const every = Math.ceil(data.length / (data.some((d) => d.name.length > 5) ? 4 : 8));
  return (
    <figure className="m-0" aria-label={label}>
      <div className="flex items-end gap-1.5 border-b border-line sm:gap-2" style={{ height }}>
        {data.map((d, i) => (
          <div
            key={i}
            className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end"
            tabIndex={0}
            aria-label={`${d.title}: ${show(d.value)}`}
          >
            <Tip>
              {d.title}: <b>{show(d.value)}</b>
            </Tip>
            {d.value > 0 && data.length <= 14 && <span className="text-sm/5 font-semibold tabular-nums">{show(d.value)}</span>}
            <span
              className={cx('rise-up w-full max-w-9 rounded-t-sm', d.value ? 'opacity-90 group-hover:opacity-100' : 'opacity-0')}
              style={{ height: `${(d.value / max) * (height - 30)}px`, background: 'linear-gradient(to top, var(--s-ready), var(--neon))' }}
            />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="mt-1.5 flex gap-1.5 text-xs/4 text-muted sm:gap-2">
        {data.map((d, i) => (
          <span key={i} className="min-w-0 flex-1 text-center whitespace-nowrap">
            {i % every === 0 ? d.name : ''}
          </span>
        ))}
      </div>
    </figure>
  );
}
