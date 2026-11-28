import React, { useEffect, useState } from 'react';
import { Cable, CheckCircle2, Loader2, PlugZap, Save } from 'lucide-react';
import { useOdooSettings, useSaveOdooSettings, useTestOdoo } from '../../hooks/useApi';

interface SettingsPageProps {
  addToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export default function SettingsPage({ addToast }: SettingsPageProps) {
  const settings = useOdooSettings(true);
  const save = useSaveOdooSettings();
  const test = useTestOdoo();

  const [url, setUrl] = useState('');
  const [db, setDb] = useState('');
  const [username, setUsername] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [testResult, setTestResult] = useState('');

  useEffect(() => {
    if (settings.data) {
      setUrl(settings.data.url);
      setDb(settings.data.db);
      setUsername(settings.data.username);
    }
  }, [settings.data]);

  const onSave = () => {
    save.mutate({ url: url.trim(), db: db.trim(), username: username.trim(), api_key: apiKey.trim() }, {
      onSuccess: () => { setApiKey(''); addToast('success', 'Settings saved'); },
      onError: (e) => addToast('error', 'Save failed', (e as Error).message),
    });
  };

  const onTest = () => {
    setTestResult('');
    test.mutate(undefined, {
      onSuccess: (r) => setTestResult(`Connected to Odoo ${r.server_version}`),
      onError: (e) => setTestResult((e as Error).message),
    });
  };

  return (
    <div className="max-w-xl">
      <header className="mb-6">
        <h1 className="flex items-center gap-2 text-xl font-semibold text-neutral-900 dark:text-neutral-100">
          <Cable className="h-5 w-5 text-indigo-600 dark:text-indigo-400" /> Settings
        </h1>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          Connect Odoo so action items can be assigned to your projects.
        </p>
      </header>

      <section className="card space-y-4 p-5">
        <h2 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">Odoo connection</h2>
        <div>
          <label className="label">Odoo URL</label>
          <input dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://company.odoo.com" className="input" />
        </div>
        <div>
          <label className="label">Database name</label>
          <input dir="ltr" value={db} onChange={(e) => setDb(e.target.value)} placeholder="company" className="input" />
        </div>
        <div>
          <label className="label">User (login email)</label>
          <input dir="ltr" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="pm@company.com" className="input" />
        </div>
        <div>
          <label className="label">
            API key{' '}
            {settings.data?.api_key_set && (
              <span className="text-emerald-600 dark:text-emerald-400">(saved — leave blank to keep it)</span>
            )}
          </label>
          <input dir="ltr" type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} className="input" />
        </div>

        <div className="flex gap-2 pt-1">
          <button onClick={onSave} disabled={save.isPending} className="btn-primary">
            {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
          </button>
          <button onClick={onTest} disabled={test.isPending} className="btn-secondary">
            {test.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlugZap className="h-4 w-4" />} Test connection
          </button>
        </div>
        {testResult && (
          <p className="rounded-lg bg-neutral-50 px-3 py-2 text-sm text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
            {testResult}
          </p>
        )}
      </section>

      <section className="card mt-4 p-5">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
          {settings.data?.langfuse_configured ? (
            <><CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> Langfuse is connected</>
          ) : (
            <><CheckCircle2 className="h-4 w-4 text-neutral-300 dark:text-neutral-600" /> Langfuse is not configured</>
          )}
        </h2>
        <p className="text-xs leading-6 text-neutral-500 dark:text-neutral-400">
          Observability is set in <code dir="ltr">backend/app/.env</code>: add <code dir="ltr">LANGFUSE_PUBLIC_KEY</code> and{' '}
          <code dir="ltr">LANGFUSE_SECRET_KEY</code> (from langfuse.com → Project Settings → API Keys), then restart the
          backend. Every transcription, summary, translation, and question is traced there.
        </p>
      </section>
    </div>
  );
}
