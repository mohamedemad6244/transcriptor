import { useState } from 'react';
import { api } from '../../api/index.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useSession } from '../../app/session.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, Icon, Panel, Segmented, Select, StateCard, Tag } from '../../ui/index.jsx';
import { List, Moment } from './parts.jsx';

export default function Analysis({ meeting: m, setMeeting, play }) {
  const { t, number } = usePrefs();
  const [show, setShow] = useState('all');
  const [kind, setKind] = useState('');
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
            <Button kind="main" busy={busy === 'on'} onClick={make}>
              {t('makeAnalysis')}
            </Button>
          )
        }
      />
    );
  const list = a.requirements ?? [];
  const kinds = [...new Set(list.map((r) => r.type).filter(Boolean))];
  const shown = list.filter(
    (r) => (show === 'all' || (show === 'fog' ? r.clear === false : r.clear !== false)) && (!kind || r.type === kind),
  );
  const fog = [
    ...(a.missing ?? []).map((x) => [t('missingArea', { name: x.area }), x.why]),
    ...(a.unclear ?? []).map((x) => [t('unclearItem', { name: x.item }), x.question]),
    ...(a.conflicts ?? []).map((x) => [t('conflict'), t('conflictText', { a: x.a, b: x.b }), x.time]),
  ];
  return (
    <div className="flex flex-col gap-5">
      <Panel icon="check" title={t('tabAnalysis')} text={t('requirementsText')}>
        {list.length > 0 ? (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <Segmented
                label={t('show')}
                value={show}
                onChange={setShow}
                items={[
                  ['all', `${t('all')} ${number(list.length)}`],
                  ['clear', `${t('clearOnes')} ${number(list.filter((r) => r.clear !== false).length)}`],
                  ['fog', `${t('needsClarity')} ${number(list.filter((r) => r.clear === false).length)}`],
                ]}
              />
              {kinds.length > 1 && (
                <Select
                  pill
                  label={t('kind')}
                  value={kind}
                  onChange={(e) => setKind(e.target.value)}
                  options={[['', t('allKinds')], ...kinds.map((k) => [k, k])]}
                  className="w-44 max-sm:flex-1"
                />
              )}
            </div>
            <ul>
              {shown.map((r, i) => (
                <li key={r.id || i} className="border-t border-line first:border-0">
                  <details className="group/req">
                    <summary className="flex min-h-13 cursor-pointer list-none items-center gap-3 rounded-md py-2 hover:bg-selected">
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ background: r.clear === false ? 'var(--s-nobody)' : 'var(--s-ready)' }}
                      />
                      <b dir="auto" className="min-w-0 flex-1">
                        {r.text}
                      </b>
                      {r.priority && (
                        <span className="text-sm text-muted max-sm:hidden">
                          <bdi>{r.priority}</bdi>
                        </span>
                      )}
                      <Icon name="down" size={16} className="text-muted transition-transform group-open/req:rotate-180" />
                    </summary>
                    <div className="flex flex-col gap-2 ps-5.5 pb-3">
                      {r.evidence && (
                        <p dir="auto" className="text-muted">
                          «{r.evidence}»
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        {r.type && (
                          <Tag>
                            <bdi>{r.type}</bdi>
                          </Tag>
                        )}
                        {r.clear === false && (
                          <Tag kind="warning" icon="warn">
                            {t('needsClarity')}
                          </Tag>
                        )}
                        <Moment time={r.time} onPlay={play} />
                      </div>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
            {!shown.length && <p className="text-muted">{t('nothingHere')}</p>}
          </>
        ) : (
          <p className="text-muted">{t('noRequirements')}</p>
        )}
      </Panel>
      {fog.length > 0 && (
        <Panel icon="ask" tone="amber" title={t('needsClarity')} text={t('fogText')}>
          <ul className="grid gap-3 xl:grid-cols-2">
            {fog.map(([name, text, time], i) => (
              <li key={i} className="rounded-md bg-warning-bg px-4 py-3 text-warning">
                <b>
                  <bdi>{name}</bdi>
                </b>
                <span dir="auto" className="block">
                  {text}
                </span>
                <Moment time={time} onPlay={play} className="text-warning" />
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {a.questions_to_ask?.length > 0 && (
        <Panel
          icon="share"
          tone="blue"
          title={t('questionsToAsk')}
          side={
            <Button
              kind="quiet"
              icon="copy"
              onClick={() =>
                run(() => navigator.clipboard.writeText(a.questions_to_ask.map((x) => `- ${x}`).join('\n')), t('copied'), 'copy')
              }
            >
              {t('copy')}
            </Button>
          }
        >
          <List items={a.questions_to_ask} icon="ask" />
        </Panel>
      )}
      {may && (
        <Button className="self-start" busy={busy === 'on'} onClick={make}>
          {t('analysisAgain')}
        </Button>
      )}
    </div>
  );
}
