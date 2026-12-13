import PageArtwork from '../../components/ui/PageArtwork';
import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Activity, BookA, Bot, Building2, Cable, CheckCircle2, CircleDollarSign, Eye, Loader2, Lock, PlugZap, Save, Monitor, X,
} from 'lucide-react';
import {
  useAppSettings, useGlossary, useOdooSettings, useSaveAppSettings, useSaveGlossary, useSaveOdooSettings, useTestOdoo,
} from '../../hooks/useApi';
import { useI18n } from '../../i18n';
import type { AddToast } from '../../App';
import { AppSettings } from '../../types';
import Select from '../../components/ui/Select';
import { ManagersAccessForm, OdooSwitch, WorkspaceForm } from './WorkspaceSettings';
import { useAccess } from '../../services/access';
import IntegrationSettings from './IntegrationSettings';

interface SettingsPageProps {
  isAdmin: boolean;
  motion: boolean;
  onMotionChange: (enabled: boolean) => void;
  addToast: AddToast;
}

type SectionKey = 'workspace' | 'ai' | 'costs' | 'glossary' | 'odoo' | 'langfuse' | 'access' | 'appearance' | 'integrations';

const SECTIONS: { key: SectionKey; label: string; icon: React.ReactNode; tone: string }[] = [
  { key: 'integrations', label: 'Integrations', icon: <PlugZap size={16} />, tone: 'bg-blue-50 text-blue-600' },
  { key: 'workspace', label: 'Workspace', icon: <Building2 className="h-4 w-4" />, tone: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300' },
  { key: 'appearance', label: 'Appearance', icon: <Monitor size={16} />, tone: 'bg-[var(--workspace-tint)] text-[var(--workspace-link)]' },
  { key: 'ai', label: 'AI and transcription', icon: <Bot className="h-4 w-4" />, tone: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300' },
  { key: 'costs', label: 'Prices', icon: <CircleDollarSign className="h-4 w-4" />, tone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300' },
  { key: 'glossary', label: 'Glossary', icon: <BookA className="h-4 w-4" />, tone: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300' },
  { key: 'odoo', label: 'Odoo connection', icon: <Cable className="h-4 w-4" />, tone: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300' },
  { key: 'langfuse', label: 'Langfuse', icon: <Activity className="h-4 w-4" />, tone: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300' },
  { key: 'access', label: 'Access', icon: <Eye className="h-4 w-4" />, tone: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300' },
];

function SectionCard({ id, active, title, description, icon, tone, children }: {
  id: SectionKey; active: SectionKey; title: string; description: string; icon: React.ReactNode; tone: string; children: React.ReactNode;
}) {
  return (
    <section hidden={active !== id} id={`settings-${id}`} className="card">
      <header className="panel-head">
        <div className="flex items-center gap-2.5"><span className={`section-icon ${tone}`}>{icon}</span><h2 className="panel-heading">{title}</h2></div>
      </header>
      <div className="space-y-4 p-[22px]">
        <p className="text-[15px] text-[var(--workspace-muted)]">{description}</p>
        {children}
      </div>
    </section>
  );
}

function SourceTag({ source }: { source?: string }) {
  const { t } = useI18n();
  if (!source) return null;
  return (
    <span className={`ms-2 rounded px-1.5 py-0.5 text-[10px] font-medium ${source === 'settings'
      ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300'
      : 'bg-neutral-100 text-neutral-500 dark:bg-neutral-800'}`}>
      {source === 'settings' ? t('set here') : t('from .env')}
    </span>
  );
}

/**
 * Fields stored by the backend (/settings/app). A saved value overrides backend/app/.env;
 * an emptied field goes back to .env. Secrets are write-only.
 */
function AppSettingsForm({ keys, addToast, secrets = [], extra }: {
  keys: { name: string; label: string; hint?: string; type?: 'text' | 'number' | 'password' | 'select' | 'checkbox'; options?: { value: string; label: string }[]; placeholder?: string }[];
  addToast: AddToast;
  secrets?: string[];
  extra?: React.ReactNode;
}) {
  const { t } = useI18n();
  const settings = useAppSettings();
  const save = useSaveAppSettings();
  const [draft, setDraft] = useState<Record<string, string | boolean>>({});

  useEffect(() => {
    if (!settings.data) return;
    const next: Record<string, string | boolean> = {};
    for (const k of keys) {
      const field = settings.data[k.name];
      if (!field) continue;
      if (secrets.includes(k.name)) next[k.name] = '';
      else if (k.type === 'checkbox') next[k.name] = !!field.value;
      else next[k.name] = field.value === null || field.value === undefined ? '' : String(field.value);
    }
    setDraft(next);
  }, [settings.data]);

  const data: AppSettings | undefined = settings.data;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const values: Record<string, string | boolean> = {};
    for (const k of keys) {
      const value = draft[k.name];
      if (value === undefined) continue;
      if (secrets.includes(k.name) && value === '') continue; // keep the stored secret
      values[k.name] = k.type === 'checkbox' ? (value ? 'true' : 'false') : value;
    }
    save.mutate(values, {
      onSuccess: () => { addToast('success', t('Settings saved')); setDraft((d) => ({ ...d, ...Object.fromEntries(secrets.map((s) => [s, ''])) })); },
      onError: (err) => addToast('error', t('Save failed'), err.message),
    });
  };

  if (settings.isLoading) return <Loader2 className="h-4 w-4 animate-spin text-neutral-400" />;
  if (settings.error) return <p className="text-sm text-red-600">{(settings.error as Error).message}</p>;

  return (
    <form onSubmit={submit} autoComplete="off" className="space-y-4">
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))]">
        {keys.map((k) => {
          const field = data?.[k.name];
          const isSecret = secrets.includes(k.name);
          return (
            <div key={k.name} className={k.type === 'checkbox' ? 'col-span-full' : ''}>
              {k.type === 'checkbox' ? (
                <label className="flex items-start gap-2.5 text-sm">
                  <input type="checkbox" className="mt-1" checked={!!draft[k.name]} onChange={(e) => setDraft({ ...draft, [k.name]: e.target.checked })} />
                  <span>
                    <span className="font-medium">{k.label}</span><SourceTag source={field?.source} />
                    {k.hint && <span className="block text-xs text-neutral-500">{k.hint}</span>}
                  </span>
                </label>
              ) : (
                <>
                  <label className="label flex items-center">
                    {k.label}
                    <SourceTag source={field?.source} />
                    {isSecret && field?.is_set && <span className="ms-2 text-[10px] text-emerald-600">● {t('saved')}</span>}
                  </label>
                  {k.type === 'select' ? (
                    <Select className="w-full" value={String(draft[k.name] ?? '')} onChange={(v) => setDraft({ ...draft, [k.name]: v })}
                      options={k.options!.map((o) => ({ value: String(o.value), label: o.label }))} />
                  ) : (
                    <input
                      dir="ltr"
                      name={`cfg-${k.name}`}
                      type={isSecret ? 'password' : k.type === 'number' ? 'number' : 'text'}
                      step={k.type === 'number' ? 'any' : undefined}
                      min={k.type === 'number' ? 0 : undefined}
                      autoComplete={isSecret ? 'new-password' : 'off'}
                      value={String(draft[k.name] ?? '')}
                      placeholder={isSecret ? (field?.is_set ? t('Saved. Type to replace it.') : t('Not set')) : k.placeholder}
                      onChange={(e) => setDraft({ ...draft, [k.name]: e.target.value })}
                      className="input font-mono !text-xs"
                    />
                  )}
                  {k.hint && <p className="mt-1 text-xs text-neutral-400">{k.hint}</p>}
                </>
              )}
            </div>
          );
        })}
      </div>
      {extra}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={save.isPending} className="btn-primary">
          {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {t('Save')}
        </button>
        <span className="text-xs text-neutral-400">{t('Applied right away, no restart. Empty a field to use the value from backend/app/.env again.')}</span>
      </div>
    </form>
  );
}

function GlossaryEditor({ addToast }: { addToast: AddToast }) {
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
  const envTerms = (glossary.data?.env_terms ?? []).filter((x) => !terms.includes(x));

  return (
    <div className="space-y-3">
      <div className="flex min-h-10 flex-wrap gap-1.5 rounded-xl border border-dashed border-neutral-200 p-2.5 dark:border-neutral-700">
        {terms.length === 0 && envTerms.length === 0 && <span className="text-xs text-neutral-400">{t('No terms yet')}</span>}
        {terms.map((term) => (
          <span key={term} dir="auto" className="chip bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
            {term}
            <button onClick={() => setTerms(terms.filter((x) => x !== term))} aria-label={t('Remove')} className="opacity-60 hover:opacity-100">
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {envTerms.map((term) => (
          <span key={`env-${term}`} title={t('From backend/app/.env (read-only)')} className="chip bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
            {term} <Lock className="h-2.5 w-2.5" />
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          value={draft}
          dir="auto"
          name="glossary-new-terms"
          autoComplete="off"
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
    </div>
  );
}

function OdooForm({ addToast }: { addToast: AddToast }) {
  const { t } = useI18n();
  const settings = useOdooSettings(true);
  const save = useSaveOdooSettings();
  const test = useTestOdoo();
  const [url, setUrl] = useState('');
  const [db, setDb] = useState('');
  const [username, setUsername] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (settings.data) {
      setUrl(settings.data.url);
      setDb(settings.data.db);
      setUsername(settings.data.username);
    }
  }, [settings.data]);

  const body = () => ({ url: url.trim(), db: db.trim(), username: username.trim(), api_key: apiKey.trim() });

  const onSave = () => save.mutate(body(), {
    onSuccess: () => { setApiKey(''); addToast('success', t('Settings saved')); },
    onError: (e) => addToast('error', t('Save failed'), (e as Error).message),
  });

  // Save first, so the test always checks exactly what is in the form.
  const onTest = async () => {
    setResult(null);
    try {
      await save.mutateAsync(body());
      setApiKey('');
      const r = await test.mutateAsync(undefined);
      setResult({ ok: true, text: t('Connected to Odoo {version}', { version: r.server_version }) });
    } catch (e) {
      setResult({ ok: false, text: (e as Error).message });
    }
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(); }} autoComplete="off" className="space-y-4">
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))]">
        <div className="min-w-0">
          <label className="label">{t('Odoo URL')}</label>
          <input dir="ltr" name="odoo-url" autoComplete="off" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://company.odoo.com" className="input" />
        </div>
        <div>
          <label className="label">{t('Database name')}</label>
          <input dir="ltr" name="odoo-db" autoComplete="off" value={db} onChange={(e) => setDb(e.target.value)} placeholder="odoo20" className="input font-mono !text-sm" />
          <p className="mt-1 text-xs text-neutral-400">{t('The technical name (case matters), not the company name.')}</p>
        </div>
        <div>
          <label className="label">{t('User (login email)')}</label>
          <input dir="ltr" name="odoo-user" autoComplete="off" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="pm@company.com" className="input" />
        </div>
        <div className="min-w-0">
          <label className="label">
            {t('API key')}{' '}
            {settings.data?.api_key_set && <span className="text-emerald-600 dark:text-emerald-400">{t('(saved, leave blank to keep it)')}</span>}
          </label>
          <input dir="ltr" name="odoo-api-key" type="password" autoComplete="new-password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} className="input" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={save.isPending} className="btn-primary">
          {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {t('Save')}
        </button>
        <button type="button" onClick={onTest} disabled={test.isPending || save.isPending} className="btn-secondary">
          {test.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlugZap className="h-4 w-4" />} {t('Save and test connection')}
        </button>
      </div>
      {result && (
        <p className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${result.ok
          ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300'
          : 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300'}`}>
          {result.ok && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />} {result.text}
        </p>
      )}
    </form>
  );
}

export default function SettingsPage({ addToast, isAdmin, motion, onMotionChange }: SettingsPageProps) {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const { me } = useAccess();
  // Server-wide sections belong to Admins of the main workspace; other workspace Admins get
  // appearance, the Odoo switch and access.
  const serverAdmin = Boolean(me?.server_admin);
  const sections = !isAdmin ? SECTIONS.filter(s => s.key === 'appearance')
    : serverAdmin ? SECTIONS : SECTIONS.filter(s => ['workspace', 'appearance', 'odoo', 'access'].includes(s.key));
  const active = sections.find(s => s.key === params.get('section'))?.key ?? (isAdmin ? 'workspace' : 'appearance');
  const go = (key: SectionKey) => setParams(p => { p.set('section', key); return p; });
  const section = (key: SectionKey) => SECTIONS.find((s) => s.key === key)!;

  return (
    <div>
      <header className="page-heading !block">
        <PageArtwork variant="settings" />
        <h1 className="page-title">{t('Settings')}</h1>
        <p className="page-description">{t('Everything here is saved in the app and applied right away.')}</p>
      </header>

      <div className="grid grid-cols-1 items-start gap-4 min-[991px]:grid-cols-[205px_minmax(0,1fr)]">
        <nav aria-label={t('Settings')} className="card min-w-0 p-2">
          <ul className="flex gap-1 overflow-x-auto pb-1 min-[991px]:sticky min-[991px]:top-20 min-[991px]:block min-[991px]:space-y-1 min-[991px]:overflow-visible">
            {sections.map((s) => (
              <li key={s.key} className="shrink-0">
                <button onClick={() => go(s.key)} aria-current={active === s.key ? 'location' : undefined} className={`nav-item w-full ${active === s.key ? 'nav-item-active' : ''}`}>
                  {s.icon} {t(s.label)}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0">
          <SectionCard active={active} id="appearance" title={t('Appearance')} icon={section('appearance').icon} tone={section('appearance').tone}
            description={t('Preferences for this browser.')}>
            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[var(--workspace-line)] p-4">
              <span>
                <span className="block font-semibold">{t('Workspace animations')}</span>
                <span className="block text-sm text-[var(--workspace-muted)]">{t('Animate page changes and the recording indicator.')}</span>
              </span>
              <input type="checkbox" role="switch" aria-label={t('Workspace animations')} checked={motion} onChange={event => onMotionChange(event.target.checked)}
                className="size-5 shrink-0 cursor-pointer accent-blue-600" />
            </label>
          </SectionCard>

          {isAdmin && <>
            {serverAdmin && active === 'integrations' && <SectionCard active={active} id="integrations"
              title={t('Integrations')} icon={section('integrations').icon} tone={section('integrations').tone}
              description={t('Configure provider apps for this server. Each user connects their own account under New meeting → Cloud import.')}>
              <IntegrationSettings />
            </SectionCard>}
            <SectionCard active={active} id="workspace" title={t('Workspace')} icon={section('workspace').icon} tone={section('workspace').tone}
              description={t('Name, ID and owner of this workspace.')}>
              <WorkspaceForm addToast={addToast} />
            </SectionCard>

            <SectionCard active={active} id="ai" title={t('AI and transcription')} icon={section('ai').icon} tone={section('ai').tone}
              description={t('The OpenAI key and the models used for transcription, speakers and analysis.')}>
              <AppSettingsForm
                addToast={addToast}
                secrets={['OPENAI_API_KEY']}
                keys={[
                  { name: 'OPENAI_API_KEY', label: t('OpenAI API key'), hint: t('Never shown again after saving.') },
                  { name: 'TRANSCRIBE_MODEL', label: t('Transcription model') },
                  { name: 'DIARIZE_MODEL', label: t('Speaker detection model') },
                  { name: 'LLM_MODEL', label: t('Summary and analysis model') },
                  { name: 'TRANSCRIPT_LLM_CORRECTION', label: t('Fix English words written in Arabic letters'), type: 'checkbox',
                    hint: t('An extra AI pass after transcription (الفيدباك → feedback). Costs one more request per meeting part.') },
                ]}
              />
            </SectionCard>

            <SectionCard active={active} id="costs" title={t('Prices')} icon={section('costs').icon} tone={section('costs').tone}
              description={t('From your OpenAI pricing page. Used for the cost on the dashboard; without a price only usage is shown.')}>
              <AppSettingsForm
                addToast={addToast}
                keys={[
                  { name: 'TRANSCRIBE_PRICE_PER_MINUTE', label: t('Transcription, USD per audio minute'), type: 'number', placeholder: '0.006' },
                  { name: 'LLM_PRICE_INPUT_PER_1M', label: t('LLM input, USD per 1M tokens'), type: 'number' },
                  { name: 'LLM_PRICE_OUTPUT_PER_1M', label: t('LLM output, USD per 1M tokens'), type: 'number' },
                ]}
              />
            </SectionCard>

            <SectionCard active={active} id="glossary" title={t('Glossary')} icon={section('glossary').icon} tone={section('glossary').tone}
              description={t('Names and terms written exactly as they should appear (clients, products, Odoo modules). They guide the transcription and the correction of English words.')}>
              <GlossaryEditor addToast={addToast} />
            </SectionCard>

            <SectionCard active={active} id="odoo" title={t('Odoo connection')} icon={section('odoo').icon} tone={section('odoo').tone}
              description={t('Connect Odoo so action items can be assigned to your projects.')}>
              <OdooSwitch addToast={addToast} />
              {serverAdmin ? <OdooForm addToast={addToast} /> : <p className="text-sm text-[var(--workspace-muted)]">{t('The Odoo connection is set by an Admin of the main workspace.')}</p>}
            </SectionCard>

            <SectionCard active={active} id="langfuse" title={t('Langfuse')} icon={section('langfuse').icon} tone={section('langfuse').tone}
              description={t('Every transcription, summary, translation and question is traced in Langfuse, with its cost.')}>
              <AppSettingsForm
                addToast={addToast}
                secrets={['LANGFUSE_SECRET_KEY']}
                keys={[
                  { name: 'LANGFUSE_HOST', label: t('Langfuse URL'), placeholder: 'https://cloud.langfuse.com' },
                  { name: 'LANGFUSE_PUBLIC_KEY', label: t('Public key'), placeholder: 'pk-lf-...' },
                  { name: 'LANGFUSE_SECRET_KEY', label: t('Secret key') },
                ]}
              />
            </SectionCard>

            <SectionCard active={active} id="access" title={t('Access')} icon={section('access').icon} tone={section('access').tone}
              description={t('Who can see which meetings.')}>
              <ManagersAccessForm addToast={addToast} />
            </SectionCard>
          </>}
        </div>
      </div>
    </div>
  );
}
