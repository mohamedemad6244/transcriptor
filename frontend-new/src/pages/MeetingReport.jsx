import { usePrefs } from '../app/prefs.jsx';
import { Avatar, Card, H2, Meta } from '../ui/index.jsx';
import { clock, List } from './meeting/parts.jsx';

// A meeting to read, not to change. Used by the shared page and the print page.
export default function MeetingReport({ meeting: m }) {
  const { t, due } = usePrefs();
  return (
    <>
      {m.summary && (
        <Card className="flex flex-col gap-3">
          <H2>{t('tabSummary')}</H2>
          <p dir="auto" className="text-[17px]/[30px]">
            {m.summary}
          </p>
        </Card>
      )}
      {m.decisions.length > 0 && (
        <Card className="flex flex-col gap-3">
          <H2>{t('decisions')}</H2>
          <List items={m.decisions} />
        </Card>
      )}
      {m.tasks.length > 0 && (
        <Card className="flex flex-col gap-3">
          <H2>{t('tabTasks')}</H2>
          <ul>
            {m.tasks.map((x, i) => (
              <li key={i} className="flex flex-wrap items-center gap-3 border-t border-line py-3 first:border-0">
                <b dir="auto" className="flex-1 basis-56">
                  {x.task ?? x.text}
                </b>
                <Meta parts={[x.owner || t('noOwner'), due(x.due)]} />
              </li>
            ))}
          </ul>
        </Card>
      )}
      {m.open_questions.length > 0 && (
        <Card className="flex flex-col gap-3">
          <H2>{t('openQuestions')}</H2>
          <List items={m.open_questions} icon="warn" />
        </Card>
      )}
      {m.segments.length > 0 && (
        <Card className="flex flex-col gap-3">
          <H2>{t('tabTranscript')}</H2>
          {m.segments.map((s, i) => (
            <div key={i} className="flex gap-3">
              <Avatar name={s.speaker} />
              <div className="min-w-0">
                <p className="text-sm font-semibold">
                  <bdi>{s.speaker}</bdi>{' '}
                  <span dir="ltr" className="font-normal text-muted">
                    {clock(s.start)}
                  </span>
                </p>
                <p dir="auto">{s.text}</p>
              </div>
            </div>
          ))}
        </Card>
      )}
    </>
  );
}
