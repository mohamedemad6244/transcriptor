import { useState } from 'react';
import { api } from '../../api/index.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useSession } from '../../app/session.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, Confirm, Panel, StateCard } from '../../ui/index.jsx';
import { List } from './parts.jsx';

export default function Summary({ meeting: m, setMeeting }) {
  const { t, number } = usePrefs();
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
    ['decisions', 'decisions', 'check', 'teal'],
    ['open_questions', 'openQuestions', 'ask', 'amber'],
    ['risks', 'risks', 'warn', 'danger'],
    ['next_steps', 'nextSteps', 'send', 'blue'],
  ].filter(([k]) => s[k]?.length);
  return (
    <div className="flex flex-col gap-5">
      <Panel icon="meetings" title={t('inShort')}>
        <p dir="auto" className="text-[17px]/[30px] text-pretty">
          {s.summary}
        </p>
      </Panel>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        {parts.map(([k, key, icon, tone]) => (
          <Panel
            key={k}
            icon={icon}
            tone={tone}
            title={t(key)}
            side={<span className="rounded-full bg-selected px-2.5 text-sm/6 font-semibold">{number(s[k].length)}</span>}
          >
            <List items={s[k]} icon={k === 'risks' || k === 'open_questions' ? 'warn' : 'check'} />
          </Panel>
        ))}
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
