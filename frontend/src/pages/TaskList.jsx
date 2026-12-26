import { useState } from 'react';
import { Link } from 'react-router-dom';
import { colourOf, GROUPS, groupTasks, STATE_NAMES, stateOf } from '../app/insight.js';
import { usePrefs } from '../app/prefs.jsx';
import { useSession } from '../app/session.jsx';
import { Avatar, Button, cx, Icon, IconButton, Menu } from '../ui/index.jsx';
import BulkDialog from './BulkDialog.jsx';
import { Moment } from './meeting/parts.jsx';
import { Fill, sendLink, SentState } from './TaskParts.jsx';

export const keyOf = (x) => `${x.meeting_id}~${x.task_id}`;
const DUE_NAMES = { late: 'fLate', today: 'fToday', week: 'dWeek', later: 'dLater', none: 'fNoDate' };

// Tasks in groups, as a list or as a board. Used for all tasks, one meeting and one project.
// chosen null means nothing can be selected. menu(task) gives extra actions.
export default function TaskList({ rows, by = 'state', board, chosen, setChosen, onEdit, menu, play, hideMeeting, start = [] }) {
  const { t, number } = usePrefs();
  const [shut, setShut] = useState(start);
  const groups = groupTasks(rows, by);
  const nameOf = (g) =>
    by === 'state'
      ? t(STATE_NAMES[g.key])
      : by === 'due'
        ? t(DUE_NAMES[g.key])
        : by === 'person'
          ? g.key || t('noOwner')
          : g.rows[0].meeting_title;
  const pick = (list, on) => {
    const keys = list.map(keyOf);
    setChosen(on ? [...new Set([...chosen, ...keys])] : chosen.filter((k) => !keys.includes(k)));
  };
  const shared = {
    chosen,
    pick,
    onEdit,
    menu,
    play,
    hideMeeting: hideMeeting || by === 'meeting',
    board,
    hideOwner: by === 'person' && board,
  };

  return (
    <div className={board ? 'flex items-start gap-4 overflow-x-auto pb-3' : 'flex flex-col gap-4'}>
      {groups.map((g) => {
        const closed = !board && shut.includes(g.key),
          all = chosen && g.rows.every((x) => chosen.includes(keyOf(x)));
        return (
          <section
            key={g.key}
            aria-label={nameOf(g)}
            className={cx('glass rounded-lg border border-line', board ? 'w-[300px] shrink-0 p-3' : 'px-3 py-2 sm:px-4')}
          >
            <header className="flex min-h-11 items-center gap-2.5">
              {chosen && !board && !closed && (
                <input
                  type="checkbox"
                  aria-label={t('chooseAllIn', { name: nameOf(g) })}
                  checked={all}
                  onChange={(e) => pick(g.rows, e.target.checked)}
                  className="size-4.5 shrink-0 cursor-pointer accent-action"
                />
              )}
              {by === 'person' && g.key ? (
                <Avatar name={g.key} size={28} />
              ) : (
                <span
                  aria-hidden="true"
                  className="size-3 shrink-0 rounded-full"
                  style={{
                    background: by === 'state' ? colourOf(g.key) : by === 'due' && g.key === 'late' ? colourOf('late') : 'var(--action)',
                  }}
                />
              )}
              <h3 className="min-w-0 flex-1 truncate font-display text-[15px] font-semibold">
                <bdi>{nameOf(g)}</bdi>
              </h3>
              <span className="rounded-full bg-selected px-2.5 text-sm/6 font-semibold tabular-nums">{number(g.rows.length)}</span>
              {!board && (
                <button
                  type="button"
                  aria-expanded={!closed}
                  aria-label={t(closed ? 'openGroup' : 'closeGroup', { name: nameOf(g) })}
                  onClick={() => setShut(closed ? shut.filter((k) => k !== g.key) : [...shut, g.key])}
                  className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full text-muted hover:bg-selected hover:text-ink"
                >
                  <Icon name="down" size={16} className={cx('transition-transform duration-150', !closed && 'rotate-180')} />
                </button>
              )}
            </header>
            {!closed && (
              <ul className={board ? 'mt-1 flex flex-col gap-2' : 'pb-1'}>
                {g.rows.map((x) => (
                  <Row key={keyOf(x)} task={x} {...shared} />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Row({ task: x, chosen, pick, onEdit, menu, play, hideMeeting, hideOwner, board }) {
  const { t, due, shortDate } = usePrefs();
  const more = menu?.(x);
  const late = stateOf(x) === 'late';
  const when = /^\d{4}-/.test(x.due ?? '') && board ? shortDate(due && new Date(`${x.due.slice(0, 10)}T12:00`)) : due(x.due);
  return (
    <li
      className={cx(
        'group/row flex items-start gap-3',
        board ? 'rounded-md border border-line bg-card/80 p-3' : 'border-t border-line py-3 first:border-0',
      )}
    >
      {chosen && (
        <span className="flex h-6.5 items-center">
          <input
            type="checkbox"
            aria-label={t('chooseTask', { name: x.task })}
            checked={chosen.includes(keyOf(x))}
            onChange={(e) => pick([x], e.target.checked)}
            className="size-4.5 shrink-0 cursor-pointer accent-action"
          />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <b dir="auto" className={cx('block', x.odoo_closed && 'font-normal text-muted line-through')}>
          {x.task}
        </b>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
          {!hideOwner && (
            <Fill person label={t('owner')} value={x.owner} missing={t('addOwner')} disabled={!onEdit} onClick={() => onEdit?.(x)} />
          )}
          <Fill
            label={t('dueDate')}
            value={when}
            missing={t('addDate')}
            late={late}
            title={x.said && t('saidInMeeting', { text: x.said })}
            disabled={!onEdit}
            onClick={() => onEdit?.(x)}
          />
          {x.assigned && <SentState sent={x} />}
          {play && <Moment time={x.time} onPlay={play} className="px-1" />}
          {!hideMeeting && (
            <Link
              to={`/meetings/${x.meeting_id}?tab=tasks`}
              className="relative min-w-0 truncate text-sm text-muted no-underline after:absolute after:inset-x-0 after:-inset-y-2 hover:underline"
            >
              <bdi>{x.meeting_title}</bdi>
            </Link>
          )}
        </div>
      </div>
      {more && (
        <Menu
          items={more}
          trigger={(p) => <IconButton icon="dots" label={t('moreFor', { name: x.task })} className="-my-2 -me-2" {...p} />}
        />
      )}
    </li>
  );
}

// Appears when tasks are chosen: set the owner or the date of all of them, or send them to Odoo.
// edit: may change these tasks (tasks.edit). Sending needs odoo.send, which is only there while Odoo is on.
export function ChosenBar({ rows, chosen, setChosen, onChanged, edit = true }) {
  const { t, count } = usePrefs();
  const { can } = useSession();
  const [open, setOpen] = useState(false);
  const mine = rows.filter((x) => chosen.includes(keyOf(x)));
  const send = mine.filter((x) => !x.assigned);
  if (!mine.length) return null;
  return (
    <div className="say sticky bottom-[calc(88px+env(safe-area-inset-bottom))] z-(--z-sticky) flex flex-wrap items-center gap-2 rounded-lg border border-action bg-raised px-4 py-3 shadow-overlay md:bottom-4">
      <b className="flex-1 basis-32">{count('taskChosen', mine.length)}</b>
      <Button kind="quiet" onClick={() => setChosen([])}>
        {t('clearChoice')}
      </Button>
      {edit && (
        <Button icon="edit" onClick={() => setOpen(true)}>
          {t('setForAll')}
        </Button>
      )}
      {can('sendToOdoo') && send.length > 0 && (
        <Button kind="main" icon="send" to={sendLink(send)}>
          {t('reviewAndSend')}
        </Button>
      )}
      {open && (
        <BulkDialog
          tasks={mine}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            setChosen([]);
            onChanged();
          }}
        />
      )}
    </div>
  );
}
export const groupOptions = (t, not = []) =>
  Object.entries(GROUPS)
    .filter(([k]) => !not.includes(k))
    .map(([k, name]) => [k, t(name)]);
