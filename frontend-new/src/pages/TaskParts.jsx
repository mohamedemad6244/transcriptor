import { asDate, usePrefs } from '../app/prefs.jsx';
import { Avatar, cx, Tag } from '../ui/index.jsx';

const startOfDay = () => new Date().setHours(0, 0, 0, 0);
export const isLate = (due) => {
  const d = asDate(due);
  return !!d && +d < startOfDay();
};
export const isToday = (due) => {
  const d = asDate(due);
  return !!d && +d === startOfDay();
};

// Owner or date in a task row. When it is missing it asks to be filled.
export function Fill({ value, missing, label, person, late, onClick, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={`${label}: ${value || missing}`}
      className={cx(
        'flex h-11 w-full min-w-0 items-center gap-2 rounded-md border px-2 text-sm disabled:cursor-default',
        !disabled && 'cursor-pointer',
        value
          ? late
            ? 'border-line bg-danger-bg font-semibold text-danger'
            : 'border-line'
          : 'border-amber bg-warning-bg font-semibold text-warning',
      )}
    >
      {person && value && <Avatar name={value} />}
      <span className="truncate">{value || missing}</span>
    </button>
  );
}

export function SentState({ sent }) {
  const { t } = usePrefs();
  if (!sent) return <Tag>{t('notSent')}</Tag>;
  const text = sent.odoo_closed ? t('doneInOdoo') : sent.odoo_stage ? t('inOdooStage', { stage: sent.odoo_stage }) : t('inOdoo');
  const tag = (
    <Tag kind="success">
      <bdi>{text}</bdi>
    </Tag>
  );
  // The address comes from the server, so only a real web address becomes a link.
  return /^https?:\/\//.test(sent.odoo_task_url ?? '') ? (
    <a
      href={sent.odoo_task_url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex min-h-10 items-center rounded-sm no-underline hover:underline"
      title={t('openInOdoo')}
    >
      {tag}
    </a>
  ) : (
    tag
  );
}
export const sendLink = (items) => `/send?${items.map((x) => `t=${encodeURIComponent(`${x.meeting_id}~${x.task_id}`)}`).join('&')}`;
