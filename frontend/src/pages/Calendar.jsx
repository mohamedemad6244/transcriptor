import { useState } from 'react';
import { readAgenda, startOfDay } from '../app/agenda.js';
import { useLoad } from '../app/hooks.js';
import { usePrefs } from '../app/prefs.jsx';
import { useAction } from '../app/toast.jsx';
import { Button, Card, cx, H2, Load, Notice, Page, Segmented, StateCard, Tag } from '../ui/index.jsx';
import Event from './Event.jsx';

const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const monthStart = (shift) => {
  const d = startOfDay();
  d.setDate(1);
  d.setMonth(d.getMonth() + shift);
  return d;
};
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

// My own meetings, from the calendars I connected: a month grid or a week list, each with its join link.
export default function Calendar() {
  const { t, date, month, weekday, longDate } = usePrefs();
  const [view, setView] = useState('month');
  const [shift, setShift] = useState(0);
  const [picked, setPicked] = useState(startOfDay());
  const [run, busy] = useAction();

  // The backend gives up to a month at a time, so a month view asks for exactly that month.
  const first = view === 'month' ? monthStart(shift) : startOfDay(shift * 7);
  const end = view === 'month' ? monthStart(shift + 1) : startOfDay(shift * 7 + 7);
  const load = useLoad(() => readAgenda(first, end), [view, shift]);
  const change = (v) => {
    setView(v);
    setShift(0);
    setPicked(startOfDay());
  };

  const title =
    view === 'month' ? `${month(first)} ${first.getFullYear()}` : t('weekRange', { from: date(first), to: date(addDays(end, -1)) });

  return (
    <Page
      title={t('calendar')}
      intro={title}
      actions={
        <>
          <Segmented
            label={t('calendarView')}
            items={[
              ['month', t('monthView')],
              ['week', t('weekView')],
            ]}
            value={view}
            onChange={change}
          />
          <Button onClick={() => setShift(shift - 1)}>{t(view === 'month' ? 'previousMonth' : 'previousWeek')}</Button>
          {shift !== 0 && <Button onClick={() => change(view)}>{t('navToday')}</Button>}
          <Button onClick={() => setShift(shift + 1)}>{t(view === 'month' ? 'nextMonth' : 'nextWeek')}</Button>
          <Button icon="sync" busy={!!busy} onClick={() => run(async () => load.setData(await readAgenda(first, end, true)))}>
            {t('refresh')}
          </Button>
        </>
      }
    >
      <Load
        load={load}
        isEmpty={(d) => !d.apps}
        empty={
          <StateCard
            icon="today"
            title={t('noApps')}
            text={t('connectCalendar')}
            actions={
              <Button kind="main" to="/settings/apps">
                {t('connectApp')}
              </Button>
            }
          />
        }
      >
        {(d) => (
          <>
            {d.failed.length > 0 && <Notice>{t('calendarPartly', { name: d.failed.join(', ') })}</Notice>}
            <div className={cx('flex flex-col gap-4', load.loading && 'opacity-60')} aria-busy={load.loading}>
              {view === 'month' ? (
                <Month first={first} events={d.events} picked={picked} onPick={setPicked} weekday={weekday} t={t} />
              ) : null}
              {(view === 'month' ? [picked] : Array.from({ length: 7 }, (_, i) => addDays(first, i))).map((day) => {
                const events = d.events.filter((e) => sameDay(e.start, day));
                return (
                  <Card key={+day} className="flex flex-col gap-2 p-4! sm:px-6!">
                    <div className="flex items-center gap-3">
                      <H2>{longDate(day)}</H2>
                      {sameDay(new Date(), day) && <Tag>{t('navToday')}</Tag>}
                    </div>
                    {events.length ? (
                      <ul>
                        {events.map((e) => (
                          <Event key={e.id} event={e} />
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-muted">{t('nothingThatDay')}</p>
                    )}
                  </Card>
                );
              })}
            </div>
          </>
        )}
      </Load>
    </Page>
  );
}

function Month({ first, events, picked, onPick, weekday, t }) {
  // Weeks start on Sunday.
  const lead = first.getDay();
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => addDays(first, i))];
  while (cells.length % 7) cells.push(null);
  const names = Array.from({ length: 7 }, (_, i) => weekday(addDays(first, i - lead)));
  return (
    <Card className="p-3! sm:p-4!">
      <div role="grid" aria-label={t('calendar')} className="grid grid-cols-7 gap-1">
        {names.map((n) => (
          <div key={n} role="columnheader" className="pb-1 text-center text-sm font-semibold text-muted">
            {n}
          </div>
        ))}
        {cells.map((day, i) => {
          if (!day) return <div key={i} aria-hidden="true" />;
          const mine = events.filter((e) => sameDay(e.start, day));
          const on = sameDay(day, picked);
          const today = sameDay(day, new Date());
          return (
            <button
              key={i}
              type="button"
              role="gridcell"
              aria-selected={on}
              aria-label={`${day.getDate()}${mine.length ? ` · ${mine.length}` : ''}`}
              onClick={() => onPick(day)}
              className={cx(
                'flex min-h-16 cursor-pointer flex-col items-start gap-1 overflow-hidden rounded-md border p-1.5 text-start outline-offset-2 outline-focus focus-visible:outline-2 sm:min-h-24',
                on ? 'border-action bg-selected' : 'border-line bg-card hover:border-line-strong',
              )}
            >
              <span className={cx('text-sm', today ? 'rounded-full bg-action px-2 font-semibold text-white' : 'text-muted')}>
                {day.getDate()}
              </span>
              {mine.slice(0, 2).map((e) => (
                <span key={e.id} dir="auto" className="hidden w-full truncate rounded-sm bg-selected px-1 text-xs text-link sm:block">
                  {e.title}
                </span>
              ))}
              {mine.length > 2 && <span className="hidden text-xs text-muted sm:block">+{mine.length - 2}</span>}
              {mine.length > 0 && <span aria-hidden="true" className="size-1.5 rounded-full bg-action sm:hidden" />}
            </button>
          );
        })}
      </div>
    </Card>
  );
}
