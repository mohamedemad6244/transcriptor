import { Link } from 'react-router-dom';
import { cx } from '../ui/index.jsx';

const TONE = { danger: 'text-danger', warning: 'text-warning', success: 'text-success' };
export default function Stat({ label, value, note, tone, to }) {
  const inside = (
    <>
      <span className="text-sm/[22px] text-muted">{label}</span>
      <b className={cx('font-display text-3xl/12 font-bold', TONE[tone])}>{value}</b>
      {note && <span className="text-sm/[22px] text-muted">{note}</span>}
    </>
  );
  const cls = 'flex flex-col rounded-lg border border-line bg-card p-4 text-ink no-underline';
  return to ? (
    <Link to={to} className={cx(cls, 'hover:bg-selected')}>
      {inside}
    </Link>
  ) : (
    <div className={cls}>{inside}</div>
  );
}
