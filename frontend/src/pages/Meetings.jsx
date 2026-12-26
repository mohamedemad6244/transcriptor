import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api/index.js';
import { orElse, useLoad } from '../app/hooks.js';
import { isoDate, usePrefs } from '../app/prefs.jsx';
import { Button, Input, Load, Page, Select, StateCard } from '../ui/index.jsx';
import MeetingCard, { isWorking } from './MeetingCard.jsx';
import { DeleteMeeting, EditMeeting } from './MeetingDialogs.jsx';

const SIZE = 12;

export default function Meetings() {
  const { t, count } = usePrefs();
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
  useEffect(() => {
    if (!working) return;
    const tick = setInterval(() => reload(true), 5000);
    return () => clearInterval(tick);
  }, [working, reload]);
  const filtered = f.q || f.project || f.status || f.days;

  return (
    <Page
      title={t('navMeetings')}
      actions={
        <Button kind="main" icon="plus" to="/meetings/new">
          {t('newMeeting')}
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-[2fr_1fr_1fr_1fr]">
        <Input
          type="search"
          label={t('searchTitles')}
          value={words}
          onChange={(e) => setWords(e.target.value)}
          dir="auto"
          className="col-span-2 lg:col-span-1"
        />
        <Select
          className="col-span-2 sm:col-span-1"
          label={t('project')}
          value={f.project}
          onChange={(e) => set({ project: e.target.value })}
          options={[['', t('allProjects')], ...(projects.data ?? []).map((p) => [p.id, p.name])]}
        />
        <Select
          label={t('status')}
          value={f.status}
          onChange={(e) => set({ status: e.target.value })}
          options={[
            ['', t('allStatuses')],
            ['transcribed', t('stReady')],
            ['transcribing', t('stWorking')],
            ['uploaded', t('stUploaded')],
            ['failed', t('stFailed')],
          ]}
        />
        <Select
          label={t('date')}
          value={f.days}
          onChange={(e) => set({ days: e.target.value })}
          options={[
            ['', t('anyTime')],
            ['7', t('last7')],
            ['30', t('last30')],
            ['90', t('last90')],
          ]}
        />
      </div>
      <Load
        load={load}
        isEmpty={(d) => !d.data.length}
        empty={
          filtered ? (
            <StateCard
              icon="ask"
              title={t('noMatches')}
              text={t('noMatchesText')}
              actions={
                <Button
                  onClick={() => {
                    setWords('');
                    setParams({});
                  }}
                >
                  {t('clearFilters')}
                </Button>
              }
            />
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
          return (
            <>
              <div className="grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(300px,1fr))] lg:gap-6" aria-busy={load.loading}>
                {d.data.map((m) => (
                  <MeetingCard
                    key={m.id}
                    meeting={m}
                    onChange={() => reload(true)}
                    onEdit={(x) => setOpen({ edit: x })}
                    onDelete={(x) => setOpen({ remove: x })}
                  />
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm text-muted">
                  {t('range', { from, to: from + d.data.length - 1, total: count('meeting', total) })}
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
            reload(true);
          }}
        />
      )}
      {open?.remove && (
        <DeleteMeeting
          meeting={open.remove}
          onClose={() => setOpen(null)}
          onDeleted={() => {
            setOpen(null);
            reload(true);
          }}
        />
      )}
    </Page>
  );
}
