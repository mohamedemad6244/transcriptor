import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api/index.js';
import { orElse, saveFile, useLoad, useNarrow } from '../../app/hooks.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useSession } from '../../app/session.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, Card, cx, H1, IconButton, Load, Menu, Meta, Tabs, Tag } from '../../ui/index.jsx';
import { isWorking, minutes } from '../MeetingCard.jsx';
import { DeleteMeeting, EditMeeting } from '../MeetingDialogs.jsx';
import Analysis from './Analysis.jsx';
import MeetingAsk from './MeetingAsk.jsx';
import MeetingTasks from './MeetingTasks.jsx';
import Notes from './Notes.jsx';
import Player from './Player.jsx';
import Processing from './Processing.jsx';
import ShareDialog from './ShareDialog.jsx';
import Summary from './Summary.jsx';
import Transcript from './Transcript.jsx';

export default function Meeting() {
  const { id } = useParams();
  const load = useLoad(() => api.meeting(id), [id]);
  const { reload } = load;
  // Checks again while the server is still writing the transcript or the translation.
  const waiting = load.data && (isWorking(load.data) || load.data.translate_status === 'translating');
  useEffect(() => {
    if (!waiting) return;
    const tick = setInterval(() => reload(true), 4000);
    return () => clearInterval(tick);
  }, [waiting, reload]);
  return (
    <div className="flex flex-1 flex-col">
      {load.data ? (
        load.data.status === 'transcribed' ? (
          <Results key={id} meeting={load.data} setMeeting={load.setData} />
        ) : (
          <Processing meeting={load.data} setMeeting={load.setData} />
        )
      ) : (
        <div className="mx-auto w-full max-w-[960px] p-6 lg:p-10">
          <Load load={load}>{() => null}</Load>
        </div>
      )}
    </div>
  );
}

const seconds = (time) => (time ?? '').split(':').reduce((sum, x) => sum * 60 + +x, 0);

function Results({ meeting: m, setMeeting }) {
  const { t, longDate, count } = usePrefs();
  const go = useNavigate();
  const narrow = useNarrow();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState('');
  const [run] = useAction();
  const player = useRef(null);
  const [at, setAt] = useState(+(params.get('at') ?? 0));
  const projects = useLoad(() => orElse(api.projects(), []));
  const project = projects.data?.find((p) => p.id === m.project_id)?.name;

  useEffect(() => {
    document.title = `${m.title} | Dawwin`;
  }, [m.title]);

  const tasks = m.summary?.action_items ?? [];
  const names = [
    ['summary', t('tabSummary')],
    ['tasks', tasks.length ? `${t('tabTasks')} ${tasks.length}` : t('tabTasks')],
    ...(narrow ? [['transcript', t('tabTranscript')]] : []),
    ['analysis', m.analysis?.requirements?.length ? `${t('tabAnalysis')} ${m.analysis.requirements.length}` : t('tabAnalysis')],
    ['ask', t('tabAsk')],
    ['notes', t('tabNotes')],
  ];
  // A link to a moment in the recording opens on the transcript.
  const wanted = params.get('tab') ?? (params.has('at') && narrow ? 'transcript' : m.summary ? 'tasks' : 'summary');
  const tab = names.some(([x]) => x === wanted) ? wanted : 'summary';
  const setTab = (x) =>
    setParams(
      (p) => {
        p.set('tab', x);
        return p;
      },
      { replace: true },
    );

  const play = useCallback((time) => player.current?.playAt(typeof time === 'number' ? time : seconds(time)), []);
  const speakers = useMemo(() => [...new Set(m.segments.map((s) => s.speaker).filter(Boolean))], [m.segments]);
  const { mayOn } = useSession();
  const may = (action) => mayOn(action, m);
  const exportAs = (format) => run(async () => saveFile(await api.exportMeeting(m.id, format), `${m.title}.${format}`));
  const shared = { meeting: m, setMeeting, play };

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 pt-5 pb-4 lg:px-8">
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <H1>
              <bdi>{m.title}</bdi>
            </H1>
            {may('meetings.edit') && <IconButton icon="edit" label={t('editDetails')} onClick={() => setOpen('edit')} />}
          </div>
          <Meta
            parts={[
              project,
              longDate(m.created_at),
              m.duration && count('minute', minutes(m.duration)),
              speakers.length > 0 && count('speaker', speakers.length),
            ]}
          />
          {m.tags?.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {m.tags.map((x) => (
                <Tag key={x}>
                  <bdi>{x}</bdi>
                </Tag>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {may('share.manage') && (
            <Button icon="share" onClick={() => setOpen('share')}>
              {t('share')}
            </Button>
          )}
          <Menu
            items={[
              ...[
                ['docx', 'exportWord'],
                ['md', 'exportMarkdown'],
                ['txt', 'exportText'],
              ]
                .filter(() => may('meetings.export'))
                .map(([f, key]) => ({ label: t(key), icon: 'download', onClick: () => exportAs(f) })),
              { label: t('printOrPdf'), icon: 'copy', to: `/meetings/${m.id}/print` },
            ]}
            trigger={(p) => (
              <Button icon="download" {...p}>
                {t('export')}
              </Button>
            )}
          />
          {(may('meetings.edit') || may('meetings.delete')) && (
            <Menu
              items={[
                may('meetings.edit') && { label: t('editDetails'), icon: 'edit', onClick: () => setOpen('edit') },
                may('meetings.delete') && { label: t('deleteMeeting'), icon: 'bin', danger: true, onClick: () => setOpen('delete') },
              ].filter(Boolean)}
              trigger={(p) => <IconButton icon="dots" label={t('more')} {...p} />}
            />
          )}
        </div>
      </header>

      <div className="grid flex-1 content-start gap-6 px-4 pb-6 lg:grid-cols-[7fr_5fr] lg:px-8">
        <Card className="flex min-w-0 flex-col gap-4 self-start pt-2! lg:min-h-[calc(100dvh-240px)]">
          <Tabs label={t('meetingParts')} items={names} value={tab} onChange={setTab} />
          <div role="tabpanel" aria-label={names.find(([x]) => x === tab)[1]} className="flex flex-1 flex-col">
            {tab === 'summary' && <Summary {...shared} />}
            {tab === 'tasks' && <MeetingTasks {...shared} />}
            {tab === 'analysis' && <Analysis {...shared} />}
            {tab === 'ask' && <MeetingAsk {...shared} />}
            {tab === 'notes' && <Notes {...shared} />}
            {tab === 'transcript' && <Transcript {...shared} at={at} />}
          </div>
        </Card>
        {!narrow && (
          <Card className={cx('sticky top-6 flex max-h-[calc(100dvh-240px)] flex-col self-start p-4!')}>
            <Transcript {...shared} at={at} title />
          </Card>
        )}
      </div>
      <Player ref={player} meeting={m} start={at} onTime={setAt} />

      {open === 'edit' && (
        <EditMeeting
          meeting={m}
          onClose={() => setOpen('')}
          onSaved={(x) => {
            setMeeting(x);
            setOpen('');
          }}
        />
      )}
      {open === 'delete' && <DeleteMeeting meeting={m} onClose={() => setOpen('')} onDeleted={() => go('/meetings')} />}
      {open === 'share' && <ShareDialog meeting={m} onClose={() => setOpen('')} />}
    </>
  );
}
