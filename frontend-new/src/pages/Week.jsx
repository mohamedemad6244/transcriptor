import { Link } from 'react-router-dom';
import { api } from '../api/index.js';
import { useLoad } from '../app/hooks.js';
import { isoDate, usePrefs } from '../app/prefs.jsx';
import { Button, Card, H2, Icon, Load, Notice, Page, StateCard } from '../ui/index.jsx';
import Stat from './Stat.jsx';
import { isLate } from './TaskParts.jsx';

export default function Week() {
  const { t, date, number, count } = usePrefs();
  const load = useLoad(async () => {
    const from = isoDate(Date.now() - 7 * 864e5);
    const [digest, meetings, tasks] = await Promise.all([api.digest(), api.meetings({ date_from: from, limit: 200 }), api.tasks()]);
    const mine = tasks.filter((x) => (x.meeting_date ?? '').slice(0, 10) >= from);
    return {
      digest,
      from,
      meetings: meetings.data,
      total: meetings.total ?? meetings.count,
      fresh: mine.length,
      done: mine.filter((x) => x.odoo_closed).length,
      late: tasks.filter((x) => !x.odoo_closed && isLate(x.due)).length,
      nobody: mine.filter((x) => !x.odoo_closed && !x.owner).length,
    };
  });
  return (
    <Page
      narrow
      title={t('navWeek')}
      intro={
        load.data && t('weekRange', { from: date(load.data.digest.from ?? load.data.from), to: date(load.data.digest.to ?? new Date()) })
      }
      actions={
        <Button className="print:hidden" onClick={() => print()}>
          {t('print')}
        </Button>
      }
    >
      <Load load={load}>
        {(d) =>
          !d.total && !d.digest.decisions.length ? (
            <StateCard icon="week" title={t('quietWeek')} text={t('quietWeekText')} />
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3 sm:gap-4">
                <Stat label={t('navMeetings')} value={number(d.total)} />
                <Stat label={t('newTasks')} value={number(d.fresh)} />
                <Stat label={t('doneTasks')} value={number(d.done)} tone={d.done ? 'success' : ''} />
              </div>
              {d.digest.summary && (
                <Card>
                  <p dir="auto" className="text-[17px]/[30px] whitespace-pre-line">
                    {d.digest.summary}
                  </p>
                </Card>
              )}
              {(d.late > 0 || d.nobody > 0) && (
                <section className="flex flex-col gap-3">
                  <H2>{t('needsAttention')}</H2>
                  {d.late > 0 && (
                    <Notice kind="danger">
                      <Link to="/tasks?show=late" className="text-inherit">
                        {count('late', d.late)}
                      </Link>
                    </Notice>
                  )}
                  {d.nobody > 0 && (
                    <Notice>
                      <Link to="/tasks?show=nobody" className="text-inherit">
                        {count('noOwner', d.nobody)}
                      </Link>
                    </Notice>
                  )}
                </section>
              )}
              {d.digest.decisions.length > 0 && (
                <Card className="flex flex-col gap-3">
                  <H2>{t('weekDecisions')}</H2>
                  <ul>
                    {d.digest.decisions.map((x, i) => (
                      <li key={i} className="flex gap-3 border-t border-line py-3 first:border-0">
                        <Icon name="check" size={16} className="mt-1.5 text-link" />
                        <div>
                          <span dir="auto" className="block">
                            {x.text}
                          </span>
                          {x.meeting_title &&
                            (x.meeting_id ? (
                              <Link to={`/meetings/${x.meeting_id}`} className="text-sm">
                                <bdi>{x.meeting_title}</bdi>
                              </Link>
                            ) : (
                              <span className="text-sm text-muted">{x.meeting_title}</span>
                            ))}
                        </div>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
              {d.meetings.length > 0 && (
                <Card className="flex flex-col gap-3">
                  <H2>{t('weekMeetingsList')}</H2>
                  <ul>
                    {d.meetings.slice(0, 20).map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-3 border-t border-line first:border-0">
                        <Link to={`/meetings/${m.id}`} className="flex min-h-11 items-center">
                          <bdi>{m.title}</bdi>
                        </Link>
                        <span className="text-sm text-muted">{date(m.created_at)}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </>
          )
        }
      </Load>
    </Page>
  );
}
