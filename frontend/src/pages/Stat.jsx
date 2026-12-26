import { Link } from 'react-router-dom';
import { useCountUp } from '../app/lively.js';
import { usePrefs } from '../app/prefs.jsx';
import { Wing } from '../feathers/Feathers.jsx';
import { cx } from '../ui/index.jsx';

const TONE = { danger: 'text-danger', warning: 'text-warning', success: 'text-success' };
const Count = ({ value }) => {
  const { number, lively } = usePrefs();
  return number(useCountUp(value, lively === 'on'));
};
// value is a number, or a ready text. onPoint(true or false) says when the pointer or keyboard is on it.
export default function Stat({ label, value, note, tone, to, onPoint }) {
  const inside = (
    <>
      <Wing />
      <span className="text-sm/[22px] text-muted">{label}</span>
      <b className={cx('stat-number font-display text-3xl/12 font-bold', TONE[tone])}>
        {typeof value === 'number' ? <Count value={value} /> : value}
      </b>
      {note && <span className="text-sm/[22px] text-muted">{note}</span>}
    </>
  );
  const cls = 'glow stat flex flex-col rounded-lg border border-line bg-card p-4 text-ink no-underline';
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
