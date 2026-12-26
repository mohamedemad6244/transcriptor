import { health } from '../../app/insight.js';
import { usePrefs } from '../../app/prefs.jsx';
import { Donut, useStateParts } from '../../ui/charts.jsx';
import { Avatar, H2, Icon } from '../../ui/index.jsx';
import { tasksOf } from './MeetingTasks.jsx';

// The short view next to the meeting: state of the tasks, who spoke, and what is still open.
export default function Glance({ meeting: m, onTab }) {
  const { t, number } = usePrefs();
  const parts = useStateParts();
  const tasks = tasksOf(m);
  const time = new Map();
  m.segments.forEach((s, i) => {
    if (!s.speaker) return;
    const end = s.end ?? m.segments[i + 1]?.start ?? s.start;
    time.set(s.speaker, (time.get(s.speaker) ?? 0) + Math.max(0, end - s.start));
  });
  const speakers = [...time].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const all = [...time.values()].reduce((a, b) => a + b, 0);
  const open = [
    ['tabAnalysis', 'analysis', 'ask', m.analysis?.requirements?.length],
    ['decisions', 'summary', 'check', m.summary?.decisions?.length],
    ['openQuestions', 'summary', 'warn', m.summary?.open_questions?.length],
    ['needsClarity', 'analysis', 'warn', m.analysis?.unclear?.length],
  ].filter((x) => x[3]);
  return (
    <div className="flex flex-col gap-6 p-1">
      {tasks.length > 0 && (
        <section className="flex flex-col gap-3">
          <H2>{t('taskState')}</H2>
          <Donut size={128} total={tasks.length} name={t('tabTasks')} parts={parts(health(tasks)).filter((p) => p.value)} />
        </section>
      )}
      {open.length > 0 && (
        <section className="grid grid-cols-2 gap-2">
          {open.map(([key, tab, icon, n]) => (
            <button
              key={key}
              type="button"
              onClick={() => onTab(tab)}
              className="flex cursor-pointer flex-col items-start rounded-md bg-selected px-3 py-2 text-start hover:outline-1 hover:outline-action"
            >
              <span className="flex items-center gap-2 font-display text-xl/7 font-bold">
                <Icon name={icon} size={16} className="text-link" />
                {number(n)}
              </span>
              <span className="text-sm/5 text-muted">{t(key)}</span>
            </button>
          ))}
        </section>
      )}
      <section className="flex flex-col gap-3">
        <H2>{t('whoSpoke')}</H2>
        {speakers.length ? (
          <ul className="flex flex-col gap-2.5">
            {speakers.map(([name, s]) => (
              <li key={name} className="flex items-center gap-3">
                <Avatar name={name} />
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-2 text-sm/5">
                    <b className="truncate">
                      <bdi>{name}</bdi>
                    </b>
                    <span className="text-muted tabular-nums">{number(Math.round((s / all) * 100))}%</span>
                  </span>
                  <span className="mt-1 block h-1.5 rounded-full bg-line">
                    <span className="block h-full rounded-full" style={{ width: `${(s / all) * 100}%`, background: 'var(--s-ready)' }} />
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">{t('noSpeakers')}</p>
        )}
      </section>
      {m.summary?.topics?.length > 0 && (
        <section className="flex flex-col gap-3">
          <H2>{t('topics')}</H2>
          <div className="flex flex-wrap gap-2">
            {m.summary.topics.map((x) => (
              <span key={x} className="rounded-full bg-selected px-3 py-1 text-sm">
                <bdi>{x}</bdi>
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
