import { api } from '../../api/index.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useSession } from '../../app/session.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, H2, Notice, StateCard, Tag } from '../../ui/index.jsx';
import { List, Moment } from './parts.jsx';

export default function Analysis({ meeting: m, setMeeting, play }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const may = useSession().mayOn('summary.generate', m);
  const make = () => run(async () => setMeeting(await api.makeAnalysis(m.id)), t('analysisReady'));
  const a = m.analysis;
  if (!a)
    return (
      <StateCard
        icon="ask"
        title={t('noAnalysis')}
        text={t('noAnalysisText')}
        actions={
          may && (
            <Button kind="main" busy={!!busy} onClick={make}>
              {t('makeAnalysis')}
            </Button>
          )
        }
      />
    );
  return (
    <div className="flex flex-col gap-4">
      {a.requirements?.length > 0 ? (
        <ul>
          {a.requirements.map((r, i) => (
            <li key={r.id || i} className="flex flex-col gap-1.5 border-t border-line py-3 first:border-0 first:pt-0">
              <div className="flex items-start gap-2">
                <b dir="auto" className="flex-1">
                  {r.text}
                </b>
                <Moment time={r.time} onPlay={play} />
              </div>
              <div className="flex flex-wrap gap-2">
                {r.type && (
                  <Tag>
                    <bdi>{r.type}</bdi>
                  </Tag>
                )}
                {r.priority && (
                  <Tag>
                    <bdi>{r.priority}</bdi>
                  </Tag>
                )}
                {r.clear === false && (
                  <Tag kind="warning" icon="warn">
                    {t('needsClarity')}
                  </Tag>
                )}
              </div>
              {r.evidence && (
                <p dir="auto" className="text-sm/[22px] text-muted">
                  «{r.evidence}»
                </p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">{t('noRequirements')}</p>
      )}
      {a.missing?.map((x, i) => (
        <Notice key={i} title={<bdi>{t('missingArea', { name: x.area })}</bdi>}>
          {x.why}
        </Notice>
      ))}
      {a.unclear?.map((x, i) => (
        <Notice key={i} title={<bdi>{t('unclearItem', { name: x.item })}</bdi>}>
          {x.question}
        </Notice>
      ))}
      {a.conflicts?.map((x, i) => (
        <Notice key={i} title={t('conflict')}>
          <span className="flex flex-wrap items-center gap-x-3">
            <bdi>{t('conflictText', { a: x.a, b: x.b })}</bdi>
            <Moment time={x.time} onPlay={play} className="text-warning" />
          </span>
        </Notice>
      ))}
      {a.questions_to_ask?.length > 0 && (
        <section className="flex flex-col gap-2">
          <H2 as="h3">{t('questionsToAsk')}</H2>
          <List items={a.questions_to_ask} icon="warn" />
        </section>
      )}
      {may && (
        <Button className="self-start" busy={!!busy} onClick={make}>
          {t('analysisAgain')}
        </Button>
      )}
    </div>
  );
}
