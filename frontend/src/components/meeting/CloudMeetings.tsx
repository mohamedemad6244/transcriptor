import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CloudDownload, ExternalLink, RefreshCw } from 'lucide-react';
import { api } from '../../services/api';
import { useI18n } from '../../i18n';
import { parseMeetingLink } from '../../utils/meetingLink';
import { useAccess } from '../../services/access';
import { Link } from 'react-router-dom';

export interface CloudProps {
  onProgress?: () => void;
  projectId: number | null;
  departmentId: number | null;
  diarize: boolean;
  onCreated: (id: string) => void;
}

const sources = {
  google: 'Google Meet · Drive',
  zoom: 'Zoom Cloud',
  microsoft: 'Teams · OneDrive',
  'google-calendar': 'Google Calendar',
  'microsoft-calendar': 'Outlook Calendar',
};
type Provider = keyof typeof sources;
type Status = { connected: boolean; configured: boolean; automatic: boolean; error?: string; last_check?: number };
type Item = { id: string; name: string; date: string; imported?: boolean; links?: string[] };

export default function CloudMeetings({ projectId, departmentId, diarize, context, initial = 'google', manage, onProgress }: CloudProps & {context: string; initial?: Provider; manage?: () => void}) {
  const { t } = useI18n();
  const cache = useQueryClient();
  const [source, setSource] = useState<Provider>(initial);
  const [queued, setQueued] = useState<string[]>([]);
  const [insights, setInsights] = useState(false);
  const { can } = useAccess();
  const [status, setStatus] = useState<Status>();
  const [storage, setStorage] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [authUrl, setAuthUrl] = useState('');
  const channel = useRef<BroadcastChannel | null>(null);
  const base = '/platforms/' + source;
  const calendar = source.endsWith('-calendar');
  const destination = { project_id: projectId, department_id: departmentId, diarize, insights };

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await action(); }
    catch (e: any) {
      const detail = e.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : t('Could not sync. Please try again.'));
    } finally { setBusy(false); }
  }

  async function load(signal?: AbortSignal) {
    const { data } = await api.get('/platforms', { signal });
    if (signal?.aborted) return;
    const info = data.providers[source];
    setStorage(data.storage);
    setStatus(info);
    setItems([]);
    if (!manage && info.connected && info.configured) {
      const result = await api.get(base + '/items', { signal });
      if (!signal?.aborted) setItems(result.data);
    }
  }

  useEffect(() => {
    const abort = new AbortController();
    setAuthUrl('');
    setQueued([]);
    setStatus(undefined);
    setItems([]);
    setBusy(true);
    setError('');
    load(abort.signal).catch(e => {
      if (!abort.signal.aborted) setError(e.response?.data?.detail || t('Could not sync. Please try again.'));
    }).finally(() => { if (!abort.signal.aborted) setBusy(false); });
    return () => { abort.abort(); channel.current?.close(); };
  }, [source]);

  useEffect(() => {
    if (!authUrl) return;
    const timeout = window.setTimeout(() => {
      channel.current?.close();
      setAuthUrl('');
      setError(t('Authorization timed out. Connect again.'));
    }, 590000);
    return () => clearTimeout(timeout);
  }, [authUrl, t]);

  async function connect() {
    const { data } = await api.post(base + '/connect');
    if (new URL(new URL(data.url).searchParams.get('redirect_uri')!).origin !== location.origin)
      return setError(t('Open MeetScribe on the registered origin or update INTEGRATION_ORIGIN before connecting.'));
    channel.current?.close();
    const receiver = new BroadcastChannel('meetscribe-oauth-' + data.state);
    channel.current = receiver;
    receiver.onmessage = ({ data: reply }) => {
      if (reply?.state !== data.state || !('code' in reply)) return;
      receiver.onmessage = null;
      channel.current = null;
      const acknowledge = (connected: boolean) => {
        receiver.postMessage({ state: data.state, connected });
        receiver.close();
      };
      setAuthUrl('');
      if (!reply.code) {
        acknowledge(false);
        return setError(t('Access was not granted.'));
      }
      run(async () => {
        try {
          await api.post(base + '/confirm', reply);
        } catch (error) {
          acknowledge(false);
          throw error;
        }
        acknowledge(true);
        cache.removeQueries({queryKey: ['agenda']});
        cache.invalidateQueries({queryKey: ['platforms']});
        if (manage) return manage();
        await load();
      });
    };
    setAuthUrl(data.url);
  }

  return <section className="space-y-3 rounded-xl border border-neutral-200 p-4 text-sm dark:border-neutral-700">
    {!manage && <label className="block">
      <span className="label">{t('Personal account')}</span>
      <select className="input" disabled={busy} value={source} onChange={e => setSource(e.target.value as Provider)}>
        {Object.entries(sources).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>}
    <p className="text-xs text-neutral-500 dark:text-neutral-400">
      {calendar ? t('Your next 30 days. Opening an invitation does not start recording.') :
        t('Import existing recordings for transcription. Originals stay on the platform.')}
      {!calendar && storage && <span className="block mt-1">{t('Storage')} · {storage === 's3' ? 'MinIO / S3' : t('Server disk')}</span>}
    </p>
    {status && !status.configured && <p role="status">{t('Server setup required. Add the provider credentials and encryption key.')}</p>}
    {status?.configured && !status.connected && (authUrl ?
      <><a className="btn-primary w-full justify-center" href={authUrl} target="_blank" rel="noopener noreferrer">
        {t('Continue to authorization')} <ExternalLink size={15} />
      </a><button className="btn-secondary mt-2" onClick={() => { channel.current?.close(); setAuthUrl(''); }}>{t('Cancel')}</button></> : <button className="btn-primary w-full justify-center" disabled={busy} onClick={() => run(connect)}>
        {t('Connect account')}
      </button>)}
    {status?.connected && <>
      <div className="flex flex-wrap gap-2">
        <button className="btn-secondary" disabled={busy} onClick={() => run(() => load())}>
          <RefreshCw size={14} /> {t('Refresh')}
        </button>
        <button className="btn-secondary" disabled={busy} onClick={() => run(async () => {
          if (!confirm(t('Disconnect this source and stop pending imports? Existing meetings will stay.'))) return;
          await api.delete(base);
          cache.removeQueries({queryKey: ['agenda']});
          cache.invalidateQueries({queryKey: ['platforms']});
          cache.invalidateQueries({queryKey: ['imports']});
          if (manage) return manage();
          await load();
        })}>{t('Disconnect account')}</button>
      </div>
      {!calendar && can('summary.generate') && <label className="flex items-start gap-2">
        <input type="checkbox" disabled={busy} checked={insights} className="mt-1" onChange={e => setInsights(e.target.checked)}/>
        {t('Generate summary and requirements after transcription (additional AI usage)')}
      </label>}
      {!calendar && status.configured && <label className="flex items-start gap-2">
        <input type="checkbox" disabled={busy} checked={status.automatic} className="mt-1"
          onChange={() => {
            if (!status.automatic && !confirm(t('Automatically import and transcribe all new recordings from this source using the selected project, department and speaker settings? Processing charges may apply.'))) return;
            run(async () => {
              await api.put(base + '/automatic', status.automatic ? null : destination);
              await load();
            });
          }} />
        {t('Auto-import new recordings every 15 minutes')}
      </label>}
      {status.last_check && <p className="text-xs">{t('Last check')} · {new Date(status.last_check * 1000).toLocaleString()}</p>}
      {status.error && <p role="alert">{status.error}</p>}
      {!manage && !busy && !error && !items.length && <p>{t('No items found.')}</p>}
      {queued.length > 0 && <Link to="/calendar" onClick={onProgress} className="block text-blue-500 underline">{t('View import progress')}</Link>}
      <div className="max-h-64 divide-y overflow-y-auto dark:divide-neutral-700">
        {items.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <div className="min-w-0 flex-1">
            <div dir="auto" className="break-words font-medium">{item.name}</div>
            <div className="text-xs text-neutral-500">{item.date.length === 10 ? item.date : new Date(item.date).toLocaleString()}</div>
          </div>
          {calendar ? item.links?.map(parseMeetingLink).map(link => link &&
            <a key={link.href} className="btn-secondary" target="_blank" rel="noopener noreferrer" href={link.href}>
              {link.platform} <ExternalLink size={14} />
            </a>) :
            <button className="btn-secondary" disabled={busy || item.imported || queued.includes(item.id)} onClick={() => run(async () => {
              await api.post(base + '/queue', { ...destination, context, file_id: item.id });
              setQueued(ids => [...ids, item.id]);
              cache.invalidateQueries({queryKey: ['imports']});
            })}><CloudDownload size={15} /> {item.imported ? t('Imported') : queued.includes(item.id) ? t('Queued') : t('Import recording')}</button>}
        </div>)}
      </div>
    </>}
    {busy && <p role="status">{t('Working…')}</p>}
    {error && <p className="text-red-500" role="alert">{error}</p>}
  </section>;
}
