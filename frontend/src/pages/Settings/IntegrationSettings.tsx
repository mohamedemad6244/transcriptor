import { useEffect, useState } from 'react';
import { Copy, Database, KeyRound } from 'lucide-react';
import { useI18n } from '../../i18n';
import { api } from '../../services/api';

const labels = { google: 'Google Meet & Calendar', microsoft: 'Teams & Outlook', zoom: 'Zoom' };
type Provider = keyof typeof labels;
type Setup = {
  providers: Record<Provider, { configured: boolean; override: boolean; in_use: boolean }>;
  encryption: boolean;
  callback: string;
  storage: string;
  bucket: string | null;
};
const endpoint = '/settings/integrations';

export default function IntegrationSettings() {
  const { t } = useI18n();
  const [setup, setSetup] = useState<Setup>();
  const [edit, setEdit] = useState<Provider>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function run(action: () => Promise<void>, failure: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(); }
    catch { setError(failure); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    run(async () => setSetup((await api.get(endpoint)).data), t('Could not load integration settings.'));
  }, []);

  function save(provider: Provider, fields: FormData | null) {
    run(async () => {
      const body = fields ? Object.fromEntries(fields) : null;
      setSetup((await api.put(endpoint + '/' + provider, body)).data);
      setEdit(undefined);
      setNotice(t('Application settings saved. Connect a personal account to verify access.'));
    }, t('Could not save. Check the credentials and disconnect any linked accounts before replacing the app.'));
  }

  return <div className="space-y-4 text-sm">
    {setup && <>
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[var(--workspace-tint)] p-4">
        <Database size={18} />
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{t('Recording storage')}</div>
          <div className="break-all text-[var(--workspace-muted)]">{setup.storage === 's3' ? 'MinIO / S3 · ' + setup.bucket : t('Server disk')}</div>
        </div>
        <button className="btn-secondary" disabled={busy} onClick={() => run(async () => {
          await api.post(endpoint + '/check-storage');
          setNotice(t('Storage test passed. The temporary file was removed.'));
        }, t('Storage test failed. Check the server configuration and read, write and delete permissions.'))}>{t('Test storage')}</button>
      </div>
      <div>
        <p className="label">{t('Register this redirect URI with each provider')}</p>
        <div className="flex items-center gap-2">
          <input readOnly dir="ltr" className="input min-w-0 font-mono text-xs" value={setup.callback} onFocus={e => e.target.select()} />
          <button className="btn-secondary" aria-label={t('Copy redirect URI')} onClick={() => run(async () => {
            await navigator.clipboard.writeText(setup.callback);
            setNotice(t('Redirect URI copied.'));
          }, t('Select and copy the address manually.'))}><Copy size={16}/></button>
        </div>
        {new URL(setup.callback).origin !== location.origin && <p className="mt-2 text-amber-600">{t('Open MeetScribe on the registered origin or update INTEGRATION_ORIGIN before connecting.')}</p>}
      </div>
      {!setup.encryption && <p className="text-amber-600">{t('Set INTEGRATION_KEY on the server first.')}</p>}
      {(Object.keys(labels) as Provider[]).map(provider => {
        const info = setup.providers[provider];
        return <div key={provider} className="border-t border-[var(--workspace-line)] pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <KeyRound size={16} />
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{labels[provider]}</div>
              <div className="text-[var(--workspace-muted)]">
                {info.in_use ? t('In use') : info.configured ? t('Credentials saved') : t('Setup required')}
              </div>
            </div>
            {!info.in_use && <button className="btn-secondary" disabled={busy || !setup.encryption}
              onClick={() => setEdit(edit === provider ? undefined : provider)}>
              {edit === provider ? t('Cancel') : t('Configure')}
            </button>}
          </div>
          {edit === provider && <form className="mt-3 space-y-3" autoComplete="off" onSubmit={e => {
            e.preventDefault();
            save(provider, new FormData(e.currentTarget));
          }}>
            <label className="block">{t('Client ID')}<input name="client_id" dir="ltr" className="input" required maxLength={4096} /></label>
            <label className="block">{t('Client secret')}<input name="client_secret" dir="ltr" type="password" autoComplete="new-password" className="input" required maxLength={4096} /></label>
            <div className="flex flex-wrap gap-2">
              <button className="btn-primary" disabled={busy}>{t('Save')}</button>
              {info.override && <button type="button" disabled={busy} className="btn-secondary" onClick={() => save(provider, null)}>{t('Use server defaults')}</button>}
            </div>
          </form>}
        </div>;
      })}
    </>}
    <div role="status">{busy ? t('Working…') : notice}</div>
    {error && <div role="alert" className="text-red-500">{error}</div>}
  </div>;
}
