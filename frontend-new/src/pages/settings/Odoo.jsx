import { useState } from 'react';
import { api } from '../../api/index.js';
import { useLoad } from '../../app/hooks.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, Card, H2, Input, Load, Notice } from '../../ui/index.jsx';

export default function Odoo() {
  const load = useLoad(api.odooSettings);
  return <Load load={load}>{(s) => <Form settings={s} onSaved={load.setData} />}</Load>;
}

function Form({ settings: s, onSaved }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const [f, setF] = useState({ url: s.url ?? '', db: s.db ?? '', username: s.username ?? '', api_key: '' });
  const [test, setTest] = useState(null);
  const set = (k) => (e) => {
    setF({ ...f, [k]: e.target.value });
    setTest(null);
  };
  const changed = ['url', 'db', 'username'].some((k) => f[k] !== (s[k] ?? '')) || f.api_key;
  return (
    <Card
      as="form"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          await run(
            async () =>
              onSaved(
                await api.saveOdooSettings({
                  url: f.url.trim(),
                  db: f.db.trim(),
                  username: f.username.trim(),
                  ...(f.api_key && { api_key: f.api_key }),
                }),
              ),
            t('saved'),
          )
        )
          setF({ ...f, api_key: '' });
      }}
    >
      <div>
        <H2>{t('odooConnection')}</H2>
        <p className="text-muted">{t('odooConnectionText')}</p>
      </div>
      <Input label={t('odooUrl')} type="url" placeholder="https://your-company.odoo.com" value={f.url} onChange={set('url')} dir="ltr" />
      <Input label={t('database')} value={f.db} onChange={set('db')} dir="ltr" autoComplete="off" />
      <Input label={t('odooLogin')} value={f.username} onChange={set('username')} dir="ltr" autoComplete="off" />
      <Input
        label={t('apiKey')}
        type="password"
        value={f.api_key}
        onChange={set('api_key')}
        dir="ltr"
        autoComplete="off"
        help={t(s.api_key_set ? 'keyKept' : 'keyMissing')}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" kind="main" busy={busy === 'on'} disabled={!changed}>
          {t('save')}
        </Button>
        <Button busy={busy === 'test'} disabled={!!changed} onClick={() => run(async () => setTest(await api.testOdoo()), '', 'test')}>
          {t('testConnection')}
        </Button>
      </div>
      {changed && <p className="text-sm text-muted">{t('saveBeforeTest')}</p>}
      <div aria-live="polite">
        {test &&
          (test.ok ? (
            <Notice kind="success" title={t('connected')}>
              {test.server_version && `Odoo ${test.server_version}`}
            </Notice>
          ) : (
            <Notice kind="danger" title={t('notConnected')}>
              <span dir="auto">{test.error}</span>
            </Notice>
          ))}
      </div>
    </Card>
  );
}
