import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/index.js';
import { orElse, useLoad } from '../app/hooks.js';
import { byPerson, isOpen } from '../app/insight.js';
import { usePrefs } from '../app/prefs.jsx';
import { useSession } from '../app/session.jsx';
import { useAction } from '../app/toast.jsx';
import { Flock } from '../feathers/Feathers.jsx';
import { Button, Card, cx, H1, H2, Icon, Input, Load, Meta, Page, Segmented, Select, StateCard } from '../ui/index.jsx';
import { Composer, Idea, Messages } from './Chat.jsx';
import { clock } from './meeting/parts.jsx';

// Two ways to find something: ask a question, or search for words.
export default function Ask({ search }) {
  const { t } = usePrefs();
  const go = useNavigate();
  const [project, setProject] = useState('');
  const projects = useLoad(() => orElse(api.projects(), []));
  const scope = (
    <Select
      pill
      icon="projects"
      label={t('lookIn')}
      value={project}
      onChange={(e) => setProject(e.target.value)}
      options={[['', t('allProjects')], ...(projects.data ?? []).map((p) => [String(p.id), p.name, { dot: p.color }])]}
      className="w-48"
    />
  );
  return (
    <Page
      icon="ask"
      title={t('navAsk')}
      intro={t(search ? 'searchIntro' : 'askIntro')}
      actions={
        <Segmented
          label={t('howToFind')}
          value={search ? '/search' : '/ask'}
          onChange={(x) => go(x)}
          items={[
            ['/ask', t('askQuestion')],
            ['/search', t('searchWords')],
          ]}
        />
      }
    >
      {search ? <Search project={project} scope={scope} /> : <Questions project={project} scope={scope} names={projects.data ?? []} />}
    </Page>
  );
}

const momentLink = (x) => `/meetings/${x.meeting_id}${x.start !== undefined ? `?at=${Math.floor(x.start)}` : ''}`;

// The conversations stay here until the page is closed or someone signs out. They are not saved on the device.
let kept = { chats: [], owner: '' };

function Questions({ project, scope, names }) {
  const { t, count } = usePrefs();
  const [run, busy] = useAction();
  const { user, access } = useSession();
  const me = `${user.id} ${access.workspace.id}`;
  if (kept.owner !== me) kept = { chats: [], owner: me };
  const [chats, setChats] = useState(kept.chats);
  const [at, setAt] = useState(null);
  const [q, setQ] = useState('');
  const [waiting, setWaiting] = useState('');
  const known = useLoad(async () => {
    const [meetings, tasks] = await Promise.all([
      orElse(
        api.meetings({ limit: 60 }).then((r) => r.data),
        [],
      ),
      orElse(api.tasks(), []),
    ]);
    return { meetings, tasks };
  });
  const keep = (next) => {
    kept.chats = next;
    setChats(next);
  };
  const chat = chats.find((c) => c.id === at);

  const ask = async (text) => {
    const question = text.trim();
    if (!question || waiting) return;
    setWaiting(question);
    setQ('');
    let answer;
    const ok = await run(async () => (answer = await api.askAll(question, project && +project)));
    setWaiting('');
    if (!ok) return setQ(question);
    const empty = !answer.sources?.length;
    const messages = [
      { role: 'user', text: question },
      {
        role: 'assistant',
        text: empty ? answer.answer || t('noAnswerText') : answer.answer,
        sources: answer.sources,
        note: empty
          ? t('noAnswer')
          : answer.meetings_searched > 0
            ? t('searchedIn', { n: count('meeting', answer.meetings_searched) })
            : '',
      },
    ];
    const id = chat?.id ?? `${Date.now()}`;
    keep(
      chat
        ? chats.map((c) => (c.id === id ? { ...c, messages: [...c.messages, ...messages] } : c))
        : [{ id, title: question, messages }, ...chats],
    );
    setAt(id);
  };

  // Ready questions, made from the person's own meetings.
  const d = known.data;
  const ready = d?.meetings.filter((m) => m.has_summary && (!project || String(m.project_id) === project)) ?? [];
  const busiest = d && byPerson(d.tasks.filter(isOpen))[0];
  const ideas = [
    ready[0] && ['check', t('qDecidedIn', { name: ready[0].title })],
    ready.find((m) => m.unclear) && ['warn', t('qUnclearIn', { name: ready.find((m) => m.unclear).title })],
    busiest && ['team', t('qPerson', { name: busiest.name })],
    names[0] && ['projects', t('qProject', { name: (names.find((p) => String(p.id) === project) ?? names[0]).name })],
    ready[1] && ['meetings', t('qAgreed', { name: ready[1].title })],
    d?.tasks[0] && ['tasks', t('qTask', { name: d.tasks[0].task })],
  ].filter(Boolean);
  const last = chat?.messages.at(-1);
  const title = last?.sources?.[0]?.meeting_title;
  const next = title ? [t('qMore', { name: title }), t('qWhoIn', { name: title })] : ideas.slice(0, 2).map(([, x]) => x);

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[252px_minmax(0,1fr)]">
      <aside
        aria-label={t('myQuestions')}
        className={cx(
          'glass flex min-w-0 flex-col gap-2 rounded-lg border border-line p-2.5 lg:sticky lg:top-6',
          !chats.length && 'max-lg:hidden',
        )}
      >
        <Button icon="plus" onClick={() => setAt(null)} disabled={!chat}>
          {t('newChat')}
        </Button>
        <h2 className="px-1.5 pt-2 font-display text-[15px] font-semibold">{t('myQuestions')}</h2>
        {chats.length ? (
          <ul className="flex gap-1 overflow-x-auto lg:max-h-[50vh] lg:flex-col lg:overflow-y-auto">
            {chats.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  aria-current={c.id === at || undefined}
                  onClick={() => setAt(c.id)}
                  className={cx(
                    'flex min-h-11 w-full min-w-44 cursor-pointer items-center rounded-md px-3 text-start text-sm/5',
                    c.id === at ? 'bg-selected font-semibold' : 'text-muted hover:bg-selected hover:text-ink',
                  )}
                >
                  <span dir="auto" className="line-clamp-2">
                    {c.title}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-1.5 pb-1 text-sm text-muted">{t('noQuestions')}</p>
        )}
      </aside>
      <div className="flex min-w-0 flex-col gap-5 lg:min-h-[calc(100dvh-200px)]">
        {chat || waiting ? (
          <Messages
            messages={chat?.messages ?? []}
            waiting={waiting}
            next={next}
            onAsk={ask}
            linkOf={(s) => (
              <Link to={momentLink(s)} className="text-sm">
                <bdi>{s.meeting_title || t('openMeeting')}</bdi>
              </Link>
            )}
          />
        ) : (
          <>
            <section className="hero neon flex min-h-52 items-center px-6 py-6 max-sm:items-end max-sm:pt-40 sm:px-9">
              <Flock scene="desk" auto="?" />
              <div className="relative sm:max-w-[54%]">
                <H1 as="h2" className="text-white">
                  {t('askHello')}
                </H1>
                <p className="text-nav-text">{t('askHelloText')}</p>
              </div>
            </section>
            {ideas.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {ideas.map(([icon, text]) => (
                  <Idea key={text} icon={icon} onClick={() => ask(text)}>
                    {text}
                  </Idea>
                ))}
              </div>
            )}
          </>
        )}
        <div className="sticky bottom-[calc(88px+env(safe-area-inset-bottom))] mt-auto md:bottom-5">
          <Composer value={q} onChange={setQ} onSend={ask} busy={!!busy} placeholder={t('writeQuestion')} autoFocus>
            <div className="flex flex-wrap items-center gap-3 px-1">
              {scope}
              <span className="text-sm text-muted max-sm:hidden">{t('askTip')}</span>
            </div>
          </Composer>
        </div>
      </div>
    </div>
  );
}

const group = (hits) => {
  const map = new Map();
  for (const h of hits) map.set(h.meeting_id, [...(map.get(h.meeting_id) ?? []), h]);
  return map;
};

function Search({ project, scope }) {
  const { t, number } = usePrefs();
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
        className="flex flex-wrap items-center gap-2"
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
        {scope}
      </form>
      {q && (
        <Load load={load} isEmpty={(x) => x && !x.length} empty={<StateCard icon="ask" title={t('noMatches')} text={t('noSearchText')} />}>
          {(hits) => (
            <div className="flex flex-col gap-4">
              {[...group(hits ?? [])].map(([id, rows]) => (
                <Card key={id} className="flex flex-col gap-2 sm:p-5">
                  <div className="flex items-center gap-3">
                    <Icon name="meetings" className="text-link" />
                    <H2 className="min-w-0 flex-1 truncate">
                      <Link to={`/meetings/${id}`} className="text-inherit no-underline hover:underline">
                        <bdi>{rows[0].title || t('openMeeting')}</bdi>
                      </Link>
                    </H2>
                    <span className="rounded-full bg-selected px-2.5 text-sm/6 font-semibold">{number(rows.length)}</span>
                  </div>
                  <ul>
                    {rows.map((h, i) => (
                      <li key={i} className="border-t border-line">
                        <Link to={momentLink(h)} className="-mx-2 block rounded-md px-2 py-2.5 text-ink no-underline hover:bg-selected">
                          <Meta parts={[h.speaker, h.time || (h.start !== undefined && clock(h.start))]} />
                          <span dir="auto" className="line-clamp-3">
                            <Marked text={h.text || h.title} words={q} />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Card>
              ))}
            </div>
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
