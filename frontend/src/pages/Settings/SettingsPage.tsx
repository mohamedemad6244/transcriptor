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
      onSuccess: () => { setApiKey(''); addToast('success', 'اتحفظت الإعدادات'); },
      onError: (e) => addToast('error', 'الحفظ فشل', (e as Error).message),
    });
  };

  const onTest = () => {
    setTestResult('');
    test.mutate(undefined, {
      onSuccess: (r) => setTestResult(`تمام ✓ متصل بـ Odoo ${r.server_version}`),
      onError: (e) => setTestResult((e as Error).message),
    });
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-6">
      <h1 className="mb-5 flex items-center gap-2 text-xl font-bold"><Cable className="h-6 w-6 text-indigo-600" /> إعدادات Odoo</h1>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <label className="mb-1 block text-sm text-slate-600">رابط Odoo</label>
          <input dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://company.odoo.com"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500" />
        </div>
        <div>
          <label className="mb-1 block text-sm text-slate-600">اسم قاعدة البيانات</label>
          <input dir="ltr" value={db} onChange={(e) => setDb(e.target.value)} placeholder="company"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500" />
        </div>
        <div>
          <label className="mb-1 block text-sm text-slate-600">المستخدم (إيميل الدخول)</label>
          <input dir="ltr" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="pm@company.com"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500" />
        </div>
        <div>
          <label className="mb-1 block text-sm text-slate-600">
            API key {settings.data?.api_key_set && <span className="text-emerald-600">(محفوظ - سيبه فاضي لو مش عايز تغيره)</span>}
          </label>
          <input dir="ltr" type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)}
            placeholder={settings.data?.api_key_set ? '••••••••' : 'من Odoo: Preferences → Account Security → API Keys'}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500" />
        </div>

        <div className="flex gap-2 pt-2">
          <button onClick={onSave} disabled={save.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} احفظ
          </button>
          <button onClick={onTest} disabled={test.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-50">
            {test.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlugZap className="h-4 w-4" />} جرّب الاتصال
          </button>
        </div>
        {testResult && <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm">{testResult}</p>}
      </section>

      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-700">
          {settings.data?.langfuse_configured
            ? <><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Langfuse شغال</>
            : <><CheckCircle2 className="h-4 w-4 text-slate-300" /> Langfuse مش متظبط</>}
        </h2>
        <p className="text-xs leading-6 text-slate-500">
          المراقبة بتتظبط من ملف <code dir="ltr">backend/app/.env</code>: حط <code dir="ltr">LANGFUSE_PUBLIC_KEY</code> و
          <code dir="ltr">LANGFUSE_SECRET_KEY</code> (من langfuse.com → Project Settings → API Keys) وبعدين شغّل الـ backend تاني.
          كل عمليات التفريغ والتلخيص والترجمة والأسئلة بتتسجل هناك.
        </p>
      </section>
    </div>
  );
}
