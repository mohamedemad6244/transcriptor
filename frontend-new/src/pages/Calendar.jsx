import { useState } from 'react';
import { readAgenda, startOfDay } from '../app/agenda.js';
import { useLoad } from '../app/hooks.js';
import { usePrefs } from '../app/prefs.jsx';
import { useAction } from '../app/toast.jsx';
import { Button, Card, cx, H2, Load, Notice, Page, StateCard, Tag } from '../ui/index.jsx';
import Event from './Event.jsx';

const sameDay = (a, b) => new Date(a).toDateString() === b.toDateString();

export default function Calendar() {
  const { t, date, longDate } = usePrefs();
  const [week, setWeek] = useState(0);
  const [run, busy] = useAction();
  const first = startOfDay(week * 7);
  const load = useLoad(() => readAgenda(startOfDay(week * 7), startOfDay(week * 7 + 7)), [week]);
  const days = Array.from({ length: 7 }, (_, i) => startOfDay(week * 7 + i));
  return (
    <Page
      title={t('calendar')}
      intro={t('weekRange', { from: date(first), to: date(days[6]) })}
      actions={
        <>
          <Button onClick={() => setWeek(week - 1)}>{t('previousWeek')}</Button>
          {week !== 0 && <Button onClick={() => setWeek(0)}>{t('navToday')}</Button>}
          <Button onClick={() => setWeek(week + 1)}>{t('nextWeek')}</Button>
          <Button
            icon="sync"
            busy={!!busy}
            onClick={() => run(async () => load.setData(await readAgenda(startOfDay(week * 7), startOfDay(week * 7 + 7), true)))}
          >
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
              {days.map((day) => {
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
