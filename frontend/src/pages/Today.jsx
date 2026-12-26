import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/index.js';
import { monthCost } from '../api/shapes.js';
import { readAgenda, startOfDay } from '../app/agenda.js';
import { orElse, useLoad } from '../app/hooks.js';
import { isoDate, usePrefs } from '../app/prefs.jsx';
import { useSession } from '../app/session.jsx';
import { useAction } from '../app/toast.jsx';
import { Button, Card, H2, Load, Meta, Page, StateCard, Tag } from '../ui/index.jsx';
import Event from './Event.jsx';
import Hero from './Hero.jsx';
import MeetingCard from './MeetingCard.jsx';
import Stat from './Stat.jsx';
import { isLate, isToday } from './TaskParts.jsx';

export const isMine = (task, user) =>
  (user.odoo_user_id && task.owner_odoo_user_id === user.odoo_user_id) || (!!task.owner && task.owner === user.display_name);

export default function Today() {
  const { t, longDate, due, number, count } = usePrefs();
  const { user } = useSession();
  const load = useLoad(async () => {
    const [recent, week, tasks, overview] = await Promise.all([
      api.meetings({ limit: 3 }),
      api.meetings({ limit: 1, date_from: isoDate(Date.now() - 7 * 864e5) }),
      api.tasks(),
      orElse(api.overview(), {}),
    ]);
    return { recent: recent.data, week: week.total ?? week.count, tasks: tasks.filter((x) => !x.odoo_closed), cost: monthCost(overview) };
  });
  const [say, setSay] = useState('');
  const open = load.data?.tasks;
  const ready = open?.filter((x) => x.owner && x.due && !isLate(x.due)).length;
  const point = (n) => (on) => setSay(on ? number(n) : '');
  const hour = new Date().getHours();
  const title = t(hour < 12 ? 'goodMorning' : 'goodEvening', { name: (user.display_name || user.username).split(' ')[0] });
  return (
    <Page
      title={title}
      hero={
        <Hero
          title={title}
          intro={longDate(new Date())}
          ready={load.error ? 0 : ready}
          total={load.error ? 0 : open?.length}
          say={say}
          auto={open?.length ? number(open.length) : ''}
          actions={
            <Button kind="main" size="lg" icon="plus" to="/meetings/new" className="hero-button">
              {t('newMeeting')}
            </Button>
          }
        />
      }
    >
      <Load
        load={load}
        isEmpty={(d) => !d.recent.length && !d.tasks.length}
        empty={
          <StateCard
            icon="meetings"
            title={t('firstMeeting')}
            text={t('firstMeetingText')}
            actions={
              <Button kind="main" icon="plus" to="/meetings/new">
                {t('newMeeting')}
              </Button>
            }
          />
        }
      >
        {(d) => {
          const late = d.tasks.filter((x) => isLate(x.due));
          const today = d.tasks.filter((x) => isToday(x.due));
          const nobody = d.tasks.filter((x) => !x.owner);
          const mine = d.tasks.filter((x) => isMine(x, user));
          const order = (x) => (isLate(x.due) ? 0 : isToday(x.due) ? 1 : x.due ? 2 : 3);
          // My own tasks first. When nothing is mine, show what needs attention in the team.
          const list = (mine.length ? mine : [...late, ...today, ...nobody.filter((x) => !late.includes(x) && !today.includes(x))])
            .toSorted((a, b) => order(a) - order(b))
            .slice(0, 6);
          return (
            <>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <Stat
                  label={t('lateTasks')}
                  value={late.length}
                  onPoint={point(late.length)}
                  tone={late.length ? 'danger' : ''}
                  to="/tasks?show=late"
                />
                <Stat label={t('todayTasks')} value={today.length} onPoint={point(today.length)} to="/tasks?show=today" />
                <Stat
                  label={t('noOwnerTasks')}
                  value={nobody.length}
                  onPoint={point(nobody.length)}
                  tone={nobody.length ? 'warning' : ''}
                  to="/tasks?show=nobody"
                />
                <Stat
                  label={t('weekMeetings')}
                  value={d.week}
                  onPoint={point(d.week)}
                  note={d.cost !== undefined && t('monthCost', { n: number(d.cost) })}
                  to="/week"
                />
              </div>
              <div className="grid items-start gap-6 lg:grid-cols-[7fr_5fr]">
                <Card className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-3">
                    <H2>{t(mine.length ? 'myTasks' : 'needsAttention')}</H2>
                    <Button kind="quiet" to={mine.length ? '/tasks?show=mine' : '/tasks'}>
                      {t('allTasks')}
                    </Button>
                  </div>
                  {!list.length && <p className="text-muted">{t('nothingWaiting')}</p>}
                  <ul>
                    {list.map((x) => (
                      <li
                        key={`${x.meeting_id}${x.task_id}`}
                        className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line py-3"
                      >
                        <div className="min-w-0 flex-1 basis-56">
                          <Link to={`/meetings/${x.meeting_id}?tab=tasks`} className="font-semibold text-ink no-underline hover:underline">
                            <bdi>{x.task}</bdi>
                          </Link>
                          <Meta parts={[x.meeting_title, x.owner || t('ownerMissing')]} />
                        </div>
                        {x.due ? (
                          <Tag kind={isLate(x.due) ? 'danger' : isToday(x.due) ? 'warning' : 'neutral'}>
                            {isLate(x.due) ? t('lateSince', { date: due(x.due) }) : isToday(x.due) ? t('navToday') : due(x.due)}
                          </Tag>
                        ) : (
                          <Tag kind="warning">{t('noDate')}</Tag>
                        )}
                      </li>
                    ))}
                  </ul>
                </Card>
                <Agenda />
              </div>
              <div className="flex items-center justify-between gap-3">
                <H2>{t('recentMeetings')}</H2>
                <Button kind="quiet" to="/meetings">
                  {t('allMeetings')}
                </Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(300px,1fr))] lg:gap-6">
                {d.recent.map((m) => (
                  <MeetingCard key={m.id} meeting={m} onChange={() => load.reload(true)} />
                ))}
              </div>
              <span className="sr-only">{count('meeting', d.recent.length)}</span>
            </>
          );
        }}
      </Load>
    </Page>
  );
}

// Today's calendar, read from the person's own connected apps.
function Agenda() {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const load = useLoad(() => readAgenda(startOfDay(), startOfDay(1)));
  const d = load.data;
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <H2>{t('todayCalendar')}</H2>
        {d?.apps > 0 && (
          <Button
            kind="quiet"
            icon="sync"
            busy={!!busy}
            onClick={() => run(async () => load.setData(await readAgenda(startOfDay(), startOfDay(1), true)))}
          >
            {t('refresh')}
          </Button>
        )}
      </div>
      {(load.error || d?.failed.length > 0) && <p className="text-muted">{t('calendarFailed')}</p>}
      {!d && !load.error && (
        <p role="status" className="text-muted">
          {t('loading')}
        </p>
      )}
      {d?.apps === 0 && (
        <>
          <p className="text-muted">{t('connectCalendar')}</p>
          <Button className="self-start" icon="apps" to="/settings/apps">
            {t('connectApp')}
          </Button>
        </>
      )}
      {d?.apps > 0 && !d.events.length && !d.failed.length && <p className="text-muted">{t('noEvents')}</p>}
      <ul>
        {d?.events.map((e) => (
          <Event key={e.id} event={e} />
        ))}
      </ul>
      {d?.apps > 0 && (
        <Button kind="quiet" className="self-start" to="/calendar">
          {t('fullCalendar')}
        </Button>
      )}
    </Card>
  );
}
