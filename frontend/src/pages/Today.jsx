import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/index.js';
import { monthCost } from '../api/shapes.js';
import { readAgenda, startOfDay } from '../app/agenda.js';
import { orElse, useLoad } from '../app/hooks.js';
import { byPerson, columns, health, insights, isOpen, stateOf } from '../app/insight.js';
import { usePrefs } from '../app/prefs.jsx';
import { useSession } from '../app/session.jsx';
import { useAction } from '../app/toast.jsx';
import { Columns, Donut, PeopleBars, useStateParts } from '../ui/charts.jsx';
import { Button, Icon, Load, Meta, Page, Panel, StateCard, Tag } from '../ui/index.jsx';
import Event from './Event.jsx';
import Hero from './Hero.jsx';
import Insights from './Insights.jsx';
import { MeetingStatus, minutes } from './MeetingCard.jsx';
import Stat, { Stats } from './Stat.jsx';
import { isLate, isToday } from './TaskParts.jsx';

export const isMine = (task, user) =>
  (user.odoo_user_id && task.owner_odoo_user_id === user.odoo_user_id) || (!!task.owner && task.owner === user.display_name);

// Chart columns with their names in the person's language.
export function useColumns() {
  const { date, shortDate, month, weekday } = usePrefs();
  return ({ step, slots }) =>
    slots.map((s) => ({
      name: step === 'month' ? month(s.from) : step === 'day' && slots.length <= 8 ? weekday(s.from) : shortDate(s.from),
      title: step === 'day' ? date(s.from) : step === 'month' ? month(s.from) : `${shortDate(s.from)} - ${shortDate(s.to)}`,
      value: s.value,
    }));
}
export const peopleRows = (tasks) =>
  byPerson(tasks.filter(isOpen)).map((p) => ({ name: p.name, health: health(p.tasks), total: p.tasks.length }));

export default function Today() {
  const { t, longDate, date, due, number, count } = usePrefs();
  const { user } = useSession();
  const parts = useStateParts();
  const named = useColumns();
  const load = useLoad(async () => {
    const [meetings, tasks, overview] = await Promise.all([api.meetings({ limit: 200 }), api.tasks(), orElse(api.overview(), {})]);
    return { meetings: meetings.data, tasks, open: tasks.filter(isOpen), cost: monthCost(overview) };
  });
  const hour = new Date().getHours();
  const [say, setSay] = useState('');
  const open = load.data?.open;
  const ready = open?.filter((x) => stateOf(x) === 'ready').length;
  const point = (n) => (on) => setSay(on ? number(n) : '');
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
            <Button kind="main" icon="plus" to="/meetings/new" className="hero-button">
              {t('newMeeting')}
            </Button>
          }
        />
      }
    >
      <Load
        load={load}
        isEmpty={(d) => !d.meetings.length && !d.tasks.length}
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
          const late = d.open.filter((x) => isLate(x.due));
          const today = d.open.filter((x) => isToday(x.due));
          const nobody = d.open.filter((x) => !x.owner);
          const mine = d.open.filter((x) => isMine(x, user));
          const order = (x) => (isLate(x.due) ? 0 : isToday(x.due) ? 1 : x.due ? 2 : 3);
          // My own tasks first. When nothing is mine, show what needs attention in the team.
          const list = (mine.length ? mine : [...late, ...today, ...nobody.filter((x) => !late.includes(x) && !today.includes(x))])
            .toSorted((a, b) => order(a) - order(b))
            .slice(0, 5);
          const people = peopleRows(d.open).slice(0, 5);
          const eight = columns(d.meetings, Date.now() - 55 * 864e5, new Date(), (m) => m.created_at);
          return (
            <>
              <Stats>
                <Stat
                  icon="warn"
                  label={t('lateTasks')}
                  value={late.length}
                  onPoint={point(late.length)}
                  tone={late.length ? 'danger' : ''}
                  to="/tasks?show=late"
                />
                <Stat icon="today" label={t('todayTasks')} value={today.length} onPoint={point(today.length)} to="/tasks?show=today" />
                <Stat
                  icon="team"
                  label={t('noOwnerTasks')}
                  value={nobody.length}
                  onPoint={point(nobody.length)}
                  tone={nobody.length ? 'warning' : ''}
                  to="/tasks?show=nobody"
                />
                <Stat
                  icon="meetings"
                  label={t('navMeetings')}
                  value={d.meetings.length}
                  onPoint={point(d.meetings.length)}
                  note={d.cost !== undefined && t('monthCost', { n: number(d.cost) })}
                  to="/meetings"
                />
              </Stats>
              <div className="grid items-stretch gap-4 lg:grid-cols-[7fr_5fr]">
                <Insights items={insights(d)} />
                <Panel
                  icon="week"
                  title={t('taskState')}
                  side={
                    <Button kind="quiet" to="/tasks">
                      {t('allTasks')}
                    </Button>
                  }
                >
                  <Donut
                    name={t('openWord')}
                    total={d.open.length}
                    parts={parts(health(d.open), { hideDone: true, link: (s) => `/tasks?show=${s}` })}
                  />
                </Panel>
              </div>
              <div className="grid items-start gap-4 lg:grid-cols-[7fr_5fr]">
                <Panel
                  icon="tasks"
                  title={t(mine.length ? 'myTasks' : 'needsAttention')}
                  side={
                    <Button kind="quiet" to={mine.length ? '/tasks?show=mine' : '/tasks'}>
                      {t('allTasks')}
                    </Button>
                  }
                >
                  {!list.length && <p className="text-muted">{t('nothingWaiting')}</p>}
                  <ul>
                    {list.map((x) => (
                      <li
                        key={`${x.meeting_id}${x.task_id}`}
                        className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line py-2.5 first:border-0"
                      >
                        <div className="min-w-0 flex-1 basis-56">
                          <Link
                            to={`/tasks?meeting=${encodeURIComponent(x.meeting_id)}`}
                            className="line-clamp-2 font-semibold text-ink no-underline hover:underline"
                          >
                            <bdi>{x.task}</bdi>
                          </Link>
                          <Meta parts={[x.meeting_title, x.owner || t('noOwner')]} />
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
                </Panel>
                <Agenda />
              </div>
              <div className="grid items-stretch gap-4 lg:grid-cols-3">
                <Panel icon="team" title={t('whoCarries')}>
                  {people.length ? (
                    <PeopleBars rows={people.map((p) => ({ ...p, to: '/tasks?group=person' }))} />
                  ) : (
                    <p className="text-muted">{t('nobodyYet')}</p>
                  )}
                </Panel>
                <Panel icon="meetings" title={t('meetingsOverTime')} text={t('last8weeks')}>
                  <Columns label={t('meetingsOverTime')} data={named(eight)} show={number} />
                </Panel>
                <Panel
                  icon="sync"
                  title={t('recentMeetings')}
                  side={
                    <Button kind="quiet" to="/meetings">
                      {t('all')}
                    </Button>
                  }
                >
                  <ul className="-mt-2">
                    {d.meetings
                      .toSorted((a, b) => new Date(b.created_at) - new Date(a.created_at))
                      .slice(0, 4)
                      .map((m) => (
                        <li key={m.id} className="border-t border-line first:border-0">
                          <Link
                            to={`/meetings/${m.id}`}
                            className="-mx-2 flex min-h-13 items-center gap-3 rounded-md px-2 py-1.5 text-ink no-underline hover:bg-selected"
                          >
                            <span className="min-w-0 flex-1">
                              <b className="block truncate">
                                <bdi>{m.title}</bdi>
                              </b>
                              <Meta parts={[date(m.created_at), m.duration && count('minute', minutes(m.duration))]} />
                            </span>
                            {m.status === 'transcribed' ? (
                              <Icon name="back" size={16} accent="currentColor" className="text-muted rtl:rotate-180" />
                            ) : (
                              <MeetingStatus meeting={m} />
                            )}
                          </Link>
                        </li>
                      ))}
                  </ul>
                </Panel>
              </div>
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
    <Panel
      icon="today"
      tone="blue"
      title={t('todayCalendar')}
      side={
        d?.apps > 0 && (
          <Button
            kind="quiet"
            icon="sync"
            busy={!!busy}
            onClick={() => run(async () => load.setData(await readAgenda(startOfDay(), startOfDay(1), true)))}
          >
            {t('refresh')}
          </Button>
        )
      }
    >
      {(load.error || d?.failed.length > 0) && (
        <div className="flex flex-col items-start gap-2">
          <p className="text-muted">{d?.failed.length ? t('calendarPartly', { name: d.failed.join(', ') }) : t('calendarFailed')}</p>
          <Button icon="apps" to="/settings/apps">
            {t('checkApps')}
          </Button>
        </div>
      )}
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
    </Panel>
  );
}
