import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/index.js';
import { orElse, useLoad } from '../app/hooks.js';
import { isoDate, usePrefs } from '../app/prefs.jsx';
import { Button, Input, Load, Page, Segmented, Select, StateCard, Tile } from '../ui/index.jsx';
import MeetingCard, { isWorking, minutes } from './MeetingCard.jsx';
import { DeleteMeeting, EditMeeting } from './MeetingDialogs.jsx';
import Stat, { Stats } from './Stat.jsx';

const SIZE = 12;

export default function Meetings() {
  const { t, count, number, month } = usePrefs();
  // Filters live in the address, so a filtered list can be saved or shared.
  const [params, setParams] = useSearchParams();
  const f = {
    q: params.get('q') ?? '',
    project: params.get('project') ?? '',
    status: params.get('status') ?? '',
    days: params.get('days') ?? '',
    page: +(params.get('page') ?? 1),
  };
  const [words, setWords] = useState(f.q);
  const [open, setOpen] = useState(null);
  const set = (next) => {
    const all = { ...f, page: 1, ...next };
    setParams(Object.fromEntries(Object.entries(all).filter(([k, v]) => v && !(k === 'page' && v === 1))), { replace: true });
  };
  useEffect(() => {
    if (words === f.q) return;
    const wait = setTimeout(() => set({ q: words }), 350);
    return () => clearTimeout(wait);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words, params]);

  const projects = useLoad(() => orElse(api.projects(), []));
  // The numbers on top are for all meetings, not only the ones on this page.
  const all = useLoad(() =>
    orElse(
      api.meetings({ limit: 200 }).then((r) => r.data),
      [],
    ),
  );
  const load = useLoad(
    () =>
      api.meetings({
        limit: SIZE,
        offset: (f.page - 1) * SIZE,
        q: f.q,
        project_id: f.project,
        status: f.status,
        date_from: f.days && isoDate(Date.now() - f.days * 864e5),
      }),
    [f.q, f.project, f.status, f.days, f.page],
  );
  const working = load.data?.data.some(isWorking);
  const { reload } = load;
  const again = () => {
    reload(true);
    all.reload(true);
  };
  useEffect(() => {
    if (!working) return;
    const tick = setInterval(() => reload(true), 5000);
    return () => clearInterval(tick);
  }, [working, reload]);
  const filtered = f.q || f.project || f.status || f.days;
  const sum = (key) => (all.data ?? []).reduce((n, m) => n + (m[key] || 0), 0);
  const clear = () => {
    setWords('');
    setParams({});
  };

  return (
    <Page
      icon="meetings"
      title={t('navMeetings')}
      intro={t('meetingsIntro')}
      actions={
        <Button kind="main" icon="plus" to="/meetings/new">
          {t('newMeeting')}
        </Button>
      }
    >
      {all.data?.length > 0 && (
        <Stats>
          <Stat icon="meetings" label={t('navMeetings')} value={all.data.length} />
          <Stat icon="today" label={t('timeRecorded')} value={count('minute', minutes(sum('duration')))} />
          <Stat icon="check" label={t('decisions')} value={sum('decisions')} to="/week?view=decisions" />
          <Stat icon="ask" label={t('needsClarity')} value={sum('unclear')} tone={sum('unclear') ? 'warning' : ''} />
        </Stats>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label={t('status')}
          value={f.status}
          onChange={(status) => set({ status })}
          items={[
            ['', t('all')],
            ['transcribed', t('stReady')],
            ['transcribing', t('stWorking')],
            ['uploaded', t('stUploaded')],
            ['failed', t('stFailed')],
          ]}
        />
        <Input
          type="search"
          hideLabel
          label={t('searchTitles')}
          placeholder={t('searchTitles')}
          value={words}
          onChange={(e) => setWords(e.target.value)}
          dir="auto"
          className="min-w-52 flex-1 max-sm:basis-full"
          inputClass="rounded-full! px-4!"
        />
        <Select
          pill
          icon="projects"
          label={t('project')}
          value={f.project}
          onChange={(e) => set({ project: e.target.value })}
          options={[['', t('allProjects')], ...(projects.data ?? []).map((p) => [String(p.id), p.name, { dot: p.color }])]}
          className="w-44 max-sm:flex-1"
        />
        <Select
          pill
          icon="today"
          label={t('date')}
          value={f.days}
          onChange={(e) => set({ days: e.target.value })}
          options={[
            ['', t('anyTime')],
            ['7', t('last7')],
            ['30', t('last30')],
            ['90', t('last90')],
          ]}
          className="w-44 max-sm:flex-1"
        />
        {filtered && (
          <Button kind="quiet" icon="close" onClick={clear}>
            {t('clearFilters')}
          </Button>
        )}
      </div>
      <Load
        load={load}
        isEmpty={(d) => !d.data.length}
        empty={
          filtered ? (
            <StateCard icon="ask" title={t('noMatches')} text={t('noMatchesText')} />
          ) : (
            <StateCard
              icon="meetings"
              title={t('firstMeeting')}
              text={t('firstMeetingText')}
              actions={
                <Button kind="main" icon="plus" to="/meetings/new">
                  {t('newMeeting')}
                </Button>
              }
            />
          )
        }
      >
        {(d) => {
          const total = d.total ?? d.count;
          const from = (f.page - 1) * SIZE + 1;
          const months = Map.groupBy ? [...Map.groupBy(d.data, (m) => m.created_at.slice(0, 7))] : [['', d.data]];
          return (
            <>
              {months.map(([key, rows], i) => (
                <section key={key} className="flex flex-col gap-3" aria-busy={load.loading}>
                  <h2 className="flex items-center gap-3 font-display text-[15px] font-semibold text-muted">
                    {key ? month(new Date(`${key}-15`)) : ''}
                    <span className="h-px flex-1 bg-line" />
                    <span className="text-sm font-normal">{count('meeting', rows.length)}</span>
                  </h2>
                  <div className="grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(320px,1fr))]">
                    {rows.map((m) => (
                      <MeetingCard
                        key={m.id}
                        meeting={m}
                        project={projects.data?.find((p) => p.id === m.project_id)}
                        onChange={again}
                        onEdit={(x) => setOpen({ edit: x })}
                        onDelete={(x) => setOpen({ remove: x })}
                      />
                    ))}
                    {i === months.length - 1 && !filtered && rows.length % 3 !== 0 && (
                      <Link
                        to="/meetings/new"
                        className="glow flex min-h-44 flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-line-strong/60 p-5 text-center text-ink no-underline hover:border-action"
                      >
                        <Tile icon="upload" big />
                        <b className="font-display">{t('addRecording')}</b>
                        <span className="text-sm text-muted">{t('addRecordingText')}</span>
                      </Link>
                    )}
                  </div>
                </section>
              ))}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm text-muted">
                  {t('range', { from: number(from), to: number(from + d.data.length - 1), total: count('meeting', total) })}
                </span>
                {total > SIZE && (
                  <div className="flex gap-2">
                    <Button disabled={f.page <= 1} onClick={() => set({ page: f.page - 1 })}>
                      {t('previous')}
                    </Button>
                    <Button disabled={from + d.data.length > total} onClick={() => set({ page: f.page + 1 })}>
                      {t('next')}
                    </Button>
                  </div>
                )}
              </div>
            </>
          );
        }}
      </Load>
      {open?.edit && (
        <EditMeeting
          meeting={open.edit}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            again();
          }}
        />
      )}
      {open?.remove && (
        <DeleteMeeting
          meeting={open.remove}
          onClose={() => setOpen(null)}
          onDeleted={() => {
            setOpen(null);
            again();
          }}
        />
      )}
    </Page>
  );
}
