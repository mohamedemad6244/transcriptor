import React, { useEffect, useState } from 'react';
import { BookA, Cable, CheckCircle2, CircleDollarSign, Loader2, PlugZap, Save, Settings as SettingsIcon, X } from 'lucide-react';
import {
  useCostSettings, useGlossary, useOdooSettings, useSaveGlossary, useSaveOdooSettings, useTestOdoo,
} from '../../hooks/useApi';
import { useI18n } from '../../i18n';
import type { AddToast } from '../../App';

interface SettingsPageProps {
  addToast: AddToast;
}

function GlossarySection({ addToast }: SettingsPageProps) {
  const { t } = useI18n();
  const glossary = useGlossary();
  const save = useSaveGlossary();
  const [terms, setTerms] = useState<string[]>([]);
  const [draft, setDraft] = useState('');

  useEffect(() => { if (glossary.data) setTerms(glossary.data.terms); }, [glossary.data]);

  const dirty = JSON.stringify(terms) !== JSON.stringify(glossary.data?.terms ?? []);
  const add = () => {
    const parts = draft.split(/[,\n،]/).map((x) => x.trim()).filter(Boolean);
    if (parts.length) setTerms((old) => [...new Set([...old, ...parts])]);
    setDraft('');
  };

  return (
    <section className="card space-y-3 p-5">
      <div>
        <h2 className="flex items-center gap-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
          <BookA className="h-4 w-4 text-indigo-600 dark:text-indigo-400" /> {t('Glossary')}
        </h2>
        <p className="mt-1 text-xs leading-5 text-neutral-500 dark:text-neutral-400">
          {t('Names and terms written exactly as they should appear (clients, products, Odoo modules). They guide the transcription and the correction of English words.')}
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {terms.length === 0 && <span className="text-xs text-neutral-400">{t('No terms yet')}</span>}
        {terms.map((term) => (
          <span key={term} dir="auto" className="chip bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300">
            {term}
            <button onClick={() => setTerms(terms.filter((x) => x !== term))} aria-label={t('Remove')} className="opacity-60 hover:opacity-100">
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {(glossary.data?.env_terms ?? []).filter((x) => !terms.includes(x)).map((term) => (
          <span key={`env-${term}`} title={t('From backend/app/.env (read-only)')} className="chip bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
            {term}
          </span>
        ))}
      </div>

      <div className="flex gap-2">
        <input
          value={draft}
          dir="auto"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
          placeholder={t('Add terms, separated by commas')}
          className="input flex-1"
        />
        <button onClick={add} disabled={!draft.trim()} className="btn-secondary">{t('Add')}</button>
        <button
          onClick={() => save.mutate(terms, {
            onSuccess: () => addToast('success', t('Glossary saved')),
            onError: (e) => addToast('error', t('Save failed'), e.message),
          })}
          disabled={!dirty || save.isPending}
          className="btn-primary"
        >
          {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {t('Save')}
        </button>
      </div>
    </section>
  );
}

function CostSection() {
  const { t } = useI18n();
  const costs = useCostSettings();
  const c = costs.data;
  const value = (n?: number, unit = '') => (n && n > 0 ? `$${n}${unit}` : t('not set'));

  return (
    <section className="card space-y-2 p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
        <CircleDollarSign className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> {t('Prices (for the cost on the dashboard)')}
      </h2>
      {c && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-neutral-500">{t('Transcription')} <code dir="ltr" className="text-xs">{c.transcribe_model}</code></dt>
          <dd dir="ltr" className="text-end font-medium">{value(c.transcribe_price_per_minute, ' / min')}</dd>
          <dt className="text-neutral-500">{t('LLM input')} <code dir="ltr" className="text-xs">{c.llm_model}</code></dt>
          <dd dir="ltr" className="text-end font-medium">{value(c.llm_price_input_per_1m, ' / 1M tokens')}</dd>
          <dt className="text-neutral-500">{t('LLM output')}</dt>
          <dd dir="ltr" className="text-end font-medium">{value(c.llm_price_output_per_1m, ' / 1M tokens')}</dd>
        </dl>
      )}
      <p className="text-xs leading-5 text-neutral-500 dark:text-neutral-400">
        {t('Prices are set in backend/app/.env (TRANSCRIBE_PRICE_PER_MINUTE, LLM_PRICE_INPUT_PER_1M, LLM_PRICE_OUTPUT_PER_1M) from your OpenAI pricing page, then restart the backend. Without a price the dashboard shows usage only, never a guessed cost.')}
      </p>
    </section>
  );
}

export default function SettingsPage({ addToast }: SettingsPageProps) {
  const { t } = useI18n();
  const settings = useOdooSettings(true);
  const save = useSaveOdooSettings();
  const test = useTestOdoo();

  const [url, setUrl] = useState('');
  const [db, setDb] = useState('');
  const [username, setUsername] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (settings.data) {
      setUrl(settings.data.url);
      setDb(settings.data.db);
      setUsername(settings.data.username);
    }
  }, [settings.data]);

  const onSave = () => {
    save.mutate({ url: url.trim(), db: db.trim(), username: username.trim(), api_key: apiKey.trim() }, {
      onSuccess: () => { setApiKey(''); addToast('success', t('Settings saved')); },
      onError: (e) => addToast('error', t('Save failed'), (e as Error).message),
    });
  };

  const onTest = () => {
    setTestResult(null);
    test.mutate(undefined, {
      onSuccess: (r) => setTestResult({ ok: true, text: t('Connected to Odoo {version}', { version: r.server_version }) }),
      onError: (e) => setTestResult({ ok: false, text: (e as Error).message }),
    });
  };

  return (
    <div className="max-w-4xl space-y-4">
      <header className="mb-2">
        <h1 className="flex items-center gap-2 text-xl font-semibold text-neutral-900 dark:text-neutral-100">
          <SettingsIcon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" /> {t('Settings')}
        </h1>
      </header>

      <GlossarySection addToast={addToast} />

      <section className="card space-y-4 p-5">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
            <Cable className="h-4 w-4 text-indigo-600 dark:text-indigo-400" /> {t('Odoo connection')}
          </h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{t('Connect Odoo so action items can be assigned to your projects.')}</p>
        </div>
        <div>
          <label className="label">{t('Odoo URL')}</label>
          <input dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://company.odoo.com" className="input" />
        </div>
        <div>
          <label className="label">{t('Database name')}</label>
          <input dir="ltr" value={db} onChange={(e) => setDb(e.target.value)} placeholder="company" className="input" />
          <p className="mt-1 text-xs text-neutral-400">{t('The technical name, not the company name. In Odoo press F12 and run odoo.info.db in the Console.')}</p>
        </div>
        <div>
          <label className="label">{t('User (login email)')}</label>
          <input dir="ltr" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="pm@company.com" className="input" />
        </div>
        <div>
          <label className="label">
            {t('API key')}{' '}
            {settings.data?.api_key_set && (
              <span className="text-emerald-600 dark:text-emerald-400">{t('(saved, leave blank to keep it)')}</span>
            )}
          </label>
          <input dir="ltr" type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} className="input" />
        </div>

        <div className="flex gap-2 pt-1">
          <button onClick={onSave} disabled={save.isPending} className="btn-primary">
            {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {t('Save')}
          </button>
          <button onClick={onTest} disabled={test.isPending} className="btn-secondary">
            {test.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlugZap className="h-4 w-4" />} {t('Test connection')}
          </button>
        </div>
        {testResult && (
          <p className={`rounded-lg px-3 py-2 text-sm ${testResult.ok
            ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300'
            : 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300'}`}>
            {testResult.text}
          </p>
        )}
      </section>

      <CostSection />

      <section className="card p-5">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
          <CheckCircle2 className={`h-4 w-4 ${settings.data?.langfuse_configured ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-300 dark:text-neutral-600'}`} />
          {settings.data?.langfuse_configured ? t('Langfuse is connected') : t('Langfuse is not configured')}
        </h2>
        <p className="text-xs leading-6 text-neutral-500 dark:text-neutral-400">
          {t('Observability is set in backend/app/.env: LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY and LANGFUSE_HOST, then restart the backend. Every transcription, summary, translation and question is traced there.')}
        </p>
      </section>
    </div>
  );
}
