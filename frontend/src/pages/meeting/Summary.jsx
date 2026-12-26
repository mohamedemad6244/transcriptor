import { useState } from 'react';
import { api } from '../../api/index.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useSession } from '../../app/session.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, Confirm, H2, StateCard, Tag } from '../../ui/index.jsx';
import { List } from './parts.jsx';

export default function Summary({ meeting: m, setMeeting }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const may = useSession().mayOn('summary.generate', m);
  const [ask, setAsk] = useState(false);
  const make = () => run(async () => setMeeting(await api.makeSummary(m.id)), t('summaryReady'));
  const s = m.summary;
  if (!s?.summary)
    return (
      <StateCard
        icon="meetings"
        title={t('noSummary')}
        text={t('noSummaryText')}
        actions={
          may && (
            <Button kind="main" busy={!!busy} onClick={make}>
              {t('makeSummary')}
            </Button>
          )
        }
      />
    );
  const parts = [
    ['decisions', 'decisions', 'check'],
    ['open_questions', 'openQuestions', 'warn'],
    ['risks', 'risks', 'warn'],
    ['next_steps', 'nextSteps', 'send'],
  ];
  return (
    <div className="flex flex-col gap-6">
      <p dir="auto" className="text-[17px]/[30px]">
        {s.summary}
      </p>
      {s.topics?.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {s.topics.map((x) => (
            <Tag key={x}>
              <bdi>{x}</bdi>
            </Tag>
          ))}
        </div>
      )}
      <div className="grid gap-6 sm:grid-cols-2">
        {parts.map(
          ([k, key, icon]) =>
            s[k]?.length > 0 && (
              <section key={k} className="flex flex-col gap-2">
                <H2 as="h3">{t(key)}</H2>
                <List items={s[k]} icon={icon} />
              </section>
            ),
        )}
      </div>
      {may && (
        <Button className="self-start" busy={!!busy} onClick={() => setAsk(true)}>
          {t('summaryAgain')}
        </Button>
      )}
      {ask && (
        <Confirm
          title={t('summaryAgain')}
          text={t('summaryAgainText')}
          action={t('summaryAgain')}
          onClose={() => setAsk(false)}
          onYes={async () => {
            await make();
            setAsk(false);
          }}
        />
      )}
    </div>
  );
}
