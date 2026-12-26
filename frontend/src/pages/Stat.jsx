import { Link } from 'react-router-dom';
import { useCountUp } from '../app/lively.js';
import { usePrefs } from '../app/prefs.jsx';
import { Wing } from '../feathers/Feathers.jsx';
import { cx, Tile } from '../ui/index.jsx';

const TONE = { danger: 'text-danger', warning: 'text-warning', success: 'text-success' };
const LOOK = { danger: 'danger', warning: 'amber', success: 'teal' };
const Count = ({ value }) => {
  const { number, lively } = usePrefs();
  return number(useCountUp(value, lively === 'on'));
};
// A small card with one number. value is a number, or a ready text.
// change is the difference from the period before. onPoint(true or false) says when the pointer or keyboard is on it.
export default function Stat({ label, value, note, icon, tone, change, to, onPoint }) {
  const { number, t } = usePrefs();
  const inside = (
    <>
      <Wing />
      {icon && <Tile icon={icon} tone={LOOK[tone] ?? 'plain'} />}
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <b className={cx('stat-number font-display text-xl/7 font-bold sm:text-2xl/8', TONE[tone])}>
            {typeof value === 'number' ? <Count value={value} /> : value}
          </b>
          {change !== undefined && change !== 0 && (
            <span dir="ltr" className="text-sm font-semibold text-muted" title={t('fromBefore')}>
              {change > 0 ? '+' : '−'}
              {number(Math.abs(change))}
            </span>
          )}
        </span>
        <span className="block text-sm/5 text-muted">{label}</span>
        {note && <span className="block text-sm/5 text-muted">{note}</span>}
      </span>
    </>
  );
  const cls = 'glow glass stat flex items-center gap-3 rounded-lg border border-line px-3.5 py-3 text-ink no-underline';
  const point = onPoint && {
    onPointerEnter: (e) => e.pointerType === 'mouse' && onPoint(true),
    onPointerLeave: () => onPoint(false),
    onFocus: () => onPoint(true),
    onBlur: () => onPoint(false),
  };
  return to ? (
    <Link to={to} className={cls} {...point}>
      {inside}
    </Link>
  ) : (
    <div className={cls}>{inside}</div>
  );
}
export const Stats = ({ children }) => <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;
