import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/index.js';
import { orElse, useLoad } from '../app/hooks.js';
import { usePrefs } from '../app/prefs.jsx';
import { useAction } from '../app/toast.jsx';
import { Button, Card, H2, Input, Load, Meta, Page, Segmented, Select, StateCard } from '../ui/index.jsx';
import { clock, Source } from './meeting/parts.jsx';

// Two ways to find something: ask a question, or search for words.
export default function Ask({ search }) {
  const { t } = usePrefs();
  const go = useNavigate();
  const [project, setProject] = useState('');
  const projects = useLoad(() => orElse(api.projects(), []));
  return (
    <Page
      narrow
      title={t('navAsk')}
      intro={t(search ? 'searchIntro' : 'askIntro')}
      actions={
        <Select
          hideLabel
          label={t('lookIn')}
          value={project}
          onChange={(e) => setProject(e.target.value)}
          options={[['', t('allProjects')], ...(projects.data ?? []).map((p) => [p.id, p.name])]}
          className="w-56"
        />
      }
    >
      <Segmented
        label={t('howToFind')}
        value={search ? '/search' : '/ask'}
        onChange={(x) => go(x)}
        items={[
          ['/ask', t('askQuestion')],
          ['/search', t('searchWords')],
        ]}
      />
      {search ? <Search project={project} /> : <Question project={project} />}
    </Page>
  );
}

const momentLink = (x) => `/meetings/${x.meeting_id}${x.start !== undefined ? `?at=${Math.floor(x.start)}` : ''}`;

function Question({ project }) {
  const { t, count } = usePrefs();
  const [run, busy] = useAction();
  const [q, setQ] = useState('');
  const [talk, setTalk] = useState(null); // { question, answer, sources, meetings_searched }
  const ask = async (e) => {
    e.preventDefault();
    const question = q.trim();
    if (!question || busy) return;
    setTalk({ question });
    if (await run(async () => setTalk({ question, ...(await api.askAll(question, project && +project)) }))) setQ('');
    else setTalk(null);
  };
  return (
    <>
      <form onSubmit={ask} className="flex flex-col gap-2">
        <div className="flex gap-2">
          <Input
            size="lg"
            hideLabel
            label={t('question')}
            placeholder={t('writeQuestion')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            dir="auto"
            className="flex-1"
            autoFocus
          />
          <Button type="submit" kind="main" size="lg" busy={!!busy} disabled={!q.trim()}>
            {t('askGo')}
          </Button>
        </div>
        <span className="text-sm text-muted">{t('askTip')}</span>
      </form>
      <div aria-live="polite" className="flex flex-col gap-5">
        {talk && (
          <p dir="auto" className="max-w-[80%] self-start rounded-lg bg-selected px-4 py-3 font-semibold">
            {talk.question}
          </p>
        )}
        {busy && (
          <p role="status" className="text-muted">
            {t('looking')}
          </p>
        )}
        {talk?.answer !== undefined &&
          (talk.sources?.length ? (
            <>
              <p dir="auto" className="text-[17px]/[30px] whitespace-pre-line">
                {talk.answer}
              </p>
              <div className="flex items-center justify-between gap-3">
                <H2>{t('sources')}</H2>
                {talk.meetings_searched > 0 && (
                  <span className="text-sm text-muted">{t('searchedIn', { n: count('meeting', talk.meetings_searched) })}</span>
                )}
              </div>
              {talk.sources.map((s, i) => (
                <Source key={i} source={s}>
                  <Link to={momentLink(s)} className="text-sm">
                    <bdi>{s.meeting_title || t('openMeeting')}</bdi>
                  </Link>
                </Source>
              ))}
            </>
          ) : (
            <StateCard icon="ask" title={t('noAnswer')} text={talk.answer || t('noAnswerText')} />
          ))}
      </div>
    </>
  );
}

function Search({ project }) {
  const { t } = usePrefs();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const [words, setWords] = useState(q);
  useEffect(() => setWords(q), [q]);
  const load = useLoad(async () => (q ? api.search(q, project) : null), [q, project]);
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setParams(words.trim() ? { q: words.trim() } : {});
        }}
        className="flex gap-2"
      >
        <Input
          size="lg"
          type="search"
          hideLabel
          label={t('searchWords')}
          placeholder={t('searchPlaceholder')}
          value={words}
          onChange={(e) => setWords(e.target.value)}
          dir="auto"
          className="flex-1"
          autoFocus
        />
        <Button type="submit" kind="main" size="lg" disabled={!words.trim()}>
          {t('search')}
        </Button>
      </form>
      {q && (
        <Load load={load} isEmpty={(x) => x && !x.length} empty={<StateCard icon="ask" title={t('noMatches')} text={t('noSearchText')} />}>
          {(hits) => (
            <ul className="flex flex-col gap-3">
              {hits?.map((h, i) => (
                <Card as="li" key={i} className="p-4!">
                  <Link to={momentLink(h)} className="font-semibold">
                    <bdi>{h.title || t('openMeeting')}</bdi>
                  </Link>
                  <Meta parts={[h.speaker, h.time || (h.start !== undefined && clock(h.start))]} />
                  {h.text && (
                    <p dir="auto" className="line-clamp-3">
                      <Marked text={h.text} words={q} />
                    </p>
                  )}
                </Card>
              ))}
            </ul>
          )}
        </Load>
      )}
    </>
  );
}
function Marked({ text, words }) {
  const at = text.toLowerCase().indexOf(words.toLowerCase());
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-sm bg-warning-bg text-warning">{text.slice(at, at + words.length)}</mark>
      {text.slice(at + words.length)}
    </>
  );
}
