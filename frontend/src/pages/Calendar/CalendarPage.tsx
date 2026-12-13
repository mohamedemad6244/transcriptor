import { useState } from 'react';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, CloudDownload, ExternalLink, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useI18n } from '../../i18n';
import { useAccess } from '../../services/access';
import { api } from '../../services/api';
import { CalendarEvent, CalendarSource, View, calendars, joinLinks, localDate, mergeEvents, occursOn, period, shift, sourceName } from '../../utils/agenda';
import CloudMeetings from '../../components/meeting/CloudMeetings';
import NewMeetingModal from '../../components/meeting/NewMeetingModal';
import Modal from '../../components/ui/Modal';
import type { AddToast } from '../../App';

type Props = {userId: number; workspaceId: number; addToast: AddToast};
type Snapshot = {items: CalendarEvent[]; stale: boolean; synced_at: number};
type Setup = {providers: Record<CalendarSource, {configured: boolean; connected: boolean}>};
type Job = {id: string; provider: string; title: string | null; state: string; created: number;
  automatic: boolean; error?: string; meeting_id?: string; transcription?: string};
const providers: Record<string,string> = {google:'Google Meet', microsoft:'Teams', zoom:'Zoom'};
const jobLabel: Record<string,string> = {queued:'Queued', retrying:'Retrying', downloading:'Downloading',
  failed:'Failed', analyzing:'Analyzing', imported:'Imported', transcribing:'Transcribing', uploaded:'Queued', transcribed:'Ready'};

export default function CalendarPage({userId, workspaceId, addToast}: Props) {
  const { t, locale } = useI18n();
  const { can } = useAccess();
  const cache = useQueryClient();
  const [view, setView] = useState<View>('Week');
  const [day, setDay] = useState(() => new Date());
  const [account, setAccount] = useState<CalendarSource>();
  const [showImport, setShowImport] = useState(false);
  const [online, setOnline] = useState(false);
  const [search, setSearch] = useState('');
  const [retry, setRetry] = useState('');
  const {start, end} = period(day, view);
  const scope = [userId, workspaceId];
  const setup = useQuery({queryKey: ['platforms', ...scope], queryFn: async () =>
    (await api.get<Setup>('/platforms')).data, refetchInterval: 60000, gcTime: 0});
  const active = calendars.filter(s => setup.data?.providers[s].connected);
  const results = useQueries({queries: active.map(source => ({
    queryKey: ['agenda', ...scope, source, start.toISOString(), end.toISOString()],
    queryFn: async ({signal}: {signal: AbortSignal}) => (await api.get<Snapshot>('/platforms/' + source + '/agenda',
      {signal, params:{start:start.toISOString(), end:end.toISOString(), refresh:true}})).data,
    staleTime: 60000, refetchInterval: 900000, gcTime: 0, retry: false,
  }))});
  const jobs = useQuery({queryKey: ['imports', ...scope], queryFn: async () =>
    (await api.get<Job[]>('/platforms/imports/history')).data, gcTime:0,
    refetchInterval: q => q.state.data?.some(j => !['failed','imported'].includes(j.state) ||
      ['uploaded','transcribing'].includes(j.transcription || '')) ? 5000 : 60000});
  const events = mergeEvents(active.map((source,i) => ({source, items: results[i].isError ? [] : results[i].data?.items || []})))
    .filter(e => (!online || joinLinks(e).length) && e.name.toLowerCase().includes(search.trim().toLowerCase()));
  const days: Date[] = [];
  for (let d = start; d < end; d = shift(d, 1)) days.push(d);
  const groups = days.map(d => ({date:d, rows:events.filter(e => occursOn(e,d))})).filter(g => g.rows.length);
  const fmt = (d: Date) => d.toLocaleDateString(locale,{month:'short', day:'numeric',year:'numeric'});
  const clock = (d: Date) => d.toLocaleTimeString(locale,{hour:'2-digit',minute:'2-digit'});
  const move = (n: number) => setDay(view === 'Month' ? new Date(start.getFullYear(),start.getMonth()+n,1) : shift(day,n*days.length));
  const busy = setup.isFetching || results.some(r=>r.isFetching);
  const refresh = () => { setup.refetch(); jobs.refetch(); results.forEach(r=>r.refetch()); };

  return <div className="space-y-5">
    <header className="page-heading">
      <div><h1 className="page-title">{t('My calendar')}</h1>
        <p className="page-description">{t('Only you can see these invitations. Joining never starts recording.')}</p>
      </div>
      {can('meetings.create') && <button className="btn-primary" onClick={()=>setShowImport(true)}>
        <CloudDownload size={16}/>{t('Cloud import')}</button>}
    </header>
    <div className="grid gap-4 md:grid-cols-2">
      {calendars.map(source=>{
        const status = setup.data?.providers[source];
        const result = results[active.indexOf(source)];
        return <div className="card flex flex-wrap items-center justify-between gap-3 p-4" key={source}>
          <div><strong>{sourceName(source)}</strong>
            <div className="mt-1 text-sm text-[var(--workspace-muted)]">
              {setup.isError ? t('Could not load integration settings.') : !status ? t('Working…') :
                !status.configured ? t('Setup required') : !status.connected ? t('Not connected') :
                result?.isError ? t('Sync failed. Refresh or reconnect this account.') : result?.data ?
                (result.data.stale ? t('Showing a saved copy') : t('Last check')) + ' · ' + new Date(result.data.synced_at*1000).toLocaleString(locale) : t('Working…')}
            </div>
          </div>
          <button className="btn-secondary" disabled={!status} onClick={()=>setAccount(source)}>
            {status?.connected ? t('Manage account') : t('Connect account')}
          </button>
        </div>;
      })}
    </div>
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--workspace-line)] p-4">
        <div className="flex flex-wrap items-center gap-1">
          <button className="icon-btn" aria-label={t('Previous')} onClick={()=>move(-1)}><ChevronLeft size={17} className="rtl:rotate-180"/></button>
          <strong>{fmt(start)}{view !== 'Day' && ' – ' + fmt(shift(end,-1))}</strong>
          <button className="icon-btn" aria-label={t('Next')} onClick={()=>move(1)}><ChevronRight size={17} className="rtl:rotate-180"/></button>
          <button className="btn-secondary" onClick={()=>setDay(new Date())}>{t('Today')}</button>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {(['Day','Week','Month'] as View[]).map(v=><button key={v} aria-pressed={v===view} className={v===view?'btn-primary':'btn-secondary'} onClick={()=>setView(v)}>{t(v)}</button>)}
          <button className="icon-btn" disabled={busy} aria-label={t('Refresh')} onClick={refresh}><RefreshCw size={16} className={busy?'animate-spin':''}/></button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4 p-4 text-sm">
        <input type="search" className="input min-w-36 flex-1" placeholder={t('Search invitations')} aria-label={t('Search invitations')} value={search} onChange={e=>setSearch(e.target.value)}/>
        <label className="flex items-center gap-2"><input type="checkbox" checked={online} onChange={e=>setOnline(e.target.checked)}/>{t('Online meetings only')}</label>
        <span className="text-[var(--workspace-muted)]">{Intl.DateTimeFormat().resolvedOptions().timeZone}</span>
      </div>
      {!groups.length && <p role="status" className="p-8 text-center text-[var(--workspace-muted)]">
        {busy ? t('Working…') : setup.isError || results.some(r=>r.isError) ? t('Could not sync. Please try again.') :
          active.length ? t('No matching invitations in this period.') : t('Connect a calendar to see your invitations.')}
      </p>}
      {groups.map(g=><div key={+g.date}>
        <h2 className="bg-[var(--workspace-tint)] px-4 py-2 text-sm font-semibold">{g.date.toLocaleDateString(locale,{weekday:'long',month:'short', day:'numeric'})}</h2>
        {g.rows.map(e=><div key={e.sources.join()+e.id} className="flex flex-wrap items-center gap-3 border-b border-[var(--workspace-line)] p-4">
          <span className="min-w-24 text-sm tabular-nums">{e.date.length===10 ? t('All day') :
            (localDate(e.date)<g.date ? t('Ongoing') : clock(localDate(e.date))) +
            (e.end && localDate(e.end)<=shift(g.date,1) ? ' – '+clock(localDate(e.end)) : '')}</span>
          <div className="min-w-36 flex-1"><div className="break-words font-semibold" dir="auto">{e.name}</div>
            <span className="text-xs text-[var(--workspace-muted)]">{e.sources.map(sourceName).join(' · ')}</span>
          </div>
          {joinLinks(e).map(link=><a className="btn-secondary" href={link.href} target="_blank" rel="noopener noreferrer" key={link.href}>
            <ExternalLink size={14}/>{t('Join')} · {link.platform}</a>)}
        </div>)}
      </div>)}
    </section>
    <section className="card p-4"><h2 className="panel-heading">{t('Recording imports')}</h2>
      {jobs.isError ? <p role="alert">{t('Could not sync. Please try again.')}</p> : !jobs.data?.length && <p className="mt-2 text-sm text-[var(--workspace-muted)]">{t('New imports and their progress will appear here.')}</p>}
      {jobs.data?.map(j=><div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[var(--workspace-line)] pt-3 text-sm" key={j.id}>
        <div className="min-w-32 flex-1">
          {j.meeting_id ? <Link to={'/meetings/'+j.meeting_id} className="font-semibold underline">{j.title}</Link> : <strong>{providers[j.provider]}</strong>}
          <div className="text-xs text-[var(--workspace-muted)]">{new Date(j.created*1000).toLocaleString(locale)} · {j.automatic?t('Automatic'):t('Manual')}</div>
          {j.error && <p className="text-red-500">{t(j.error)}</p>}
        </div>
        <span>{t(jobLabel[j.state==='imported' && j.transcription ? j.transcription : j.state] || j.state)}</span>
        {j.state==='failed' && <button disabled={!!retry} className="btn-secondary" onClick={async()=>{
          setRetry(j.id);
          try { await api.post('/platforms/imports/'+j.id+'/retry'); await jobs.refetch(); }
          catch { addToast('error',t('Could not sync. Please try again.')); }
          finally { setRetry(''); }
        }}>{t('Retry import')}</button>}
      </div>)}
    </section>
    {account && <Modal title={sourceName(account)} onClose={()=>setAccount(undefined)}>
      <CloudMeetings initial={account} manage={()=>{setAccount(undefined);setup.refetch();}}
        projectId={null} departmentId={null} diarize={false} context="" onCreated={()=>{}}/>
    </Modal>}
    {showImport && <NewMeetingModal openCloud addToast={addToast} onClose={()=>{setShowImport(false);jobs.refetch();}} onCreated={()=>setShowImport(false)}/>}
  </div>;
}
