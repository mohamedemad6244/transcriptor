import { asDate, usePrefs } from '../app/prefs.jsx';
import { Avatar, cx, Icon, Tag } from '../ui/index.jsx';

const startOfDay = () => new Date().setHours(0, 0, 0, 0);
export const isLate = (due) => {
  const d = asDate(due);
  return !!d && +d < startOfDay();
};
export const isToday = (due) => {
  const d = asDate(due);
  return !!d && +d === startOfDay();
};

// Owner or date of a task, as a small button. When it is missing it asks to be filled.
export function Fill({ value, missing, label, person, late, onClick, disabled, title }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title || undefined}
      aria-label={`${label}: ${value || missing}`}
      className={cx(
        'relative inline-flex h-8 max-w-full min-w-0 items-center gap-1.5 rounded-full border px-2.5 text-sm transition-colors duration-100 after:absolute after:-inset-y-1.5 after:inset-x-0 disabled:cursor-default',
        !disabled && 'cursor-pointer hover:border-action',
        value
          ? late
            ? 'border-transparent bg-danger-bg font-semibold text-danger'
            : 'border-line bg-card/70'
          : 'border-dashed border-amber text-warning hover:bg-warning-bg',
        person && value && 'ps-1',
      )}
    >
      {person && value ? <Avatar name={value} size={24} /> : <Icon name={person ? 'team' : 'today'} size={16} accent="currentColor" />}
      <span className="truncate">
        <bdi>{value || missing}</bdi>
      </span>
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
