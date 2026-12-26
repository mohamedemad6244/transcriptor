import { useState } from 'react';
import { api } from '../../api/index.js';
import { orElse, useLoad } from '../../app/hooks.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, Card, Checkbox, H2, Input, Load, Select } from '../../ui/index.jsx';

// Settings kept by the server. The list comes from the API, so a new setting appears here without new code.
export default function System() {
  const { t } = usePrefs();
  const load = useLoad(async () => ({ fields: await api.appSettings(), costs: await orElse(api.costs(), []) }));
  return (
    <Load load={load}>
      {(d) => (
        <>
          <Form key={JSON.stringify(d.fields)} fields={d.fields} onSaved={() => load.reload(true)} />
          {d.costs.length > 0 && (
            <Card className="flex flex-col gap-3">
              <div>
                <H2>{t('prices')}</H2>
                <p className="text-muted">{t('pricesText')}</p>
              </div>
              <dl>
                {d.costs.map((c) => (
                  <div key={c.name} className="flex flex-wrap justify-between gap-3 border-t border-line py-2.5" dir="ltr">
                    <dt>{c.name}</dt>
                    <dd className="m-0 font-semibold">{c.value === null || c.value === '' ? '?' : String(c.value)}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          )}
        </>
      )}
    </Load>
  );
}

function Form({ fields, onSaved }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const [f, setF] = useState(() => Object.fromEntries(fields.map((x) => [x.name, x.value])));
  const [clear, setClear] = useState([]);
  // Only what changed is sent. An empty secret keeps its old value; clear_NAME removes it.
  const body = {
    ...Object.fromEntries(fields.filter((x) => f[x.name] !== x.value).map((x) => [x.name, f[x.name]])),
    ...Object.fromEntries(clear.map((n) => [`clear_${n}`, true])),
  };
  const set = (name) => (e) => setF({ ...f, [name]: e.target.value });
  return (
    <Card
      as="form"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await run(() => api.saveAppSettings(body), t('saved'))) onSaved();
      }}
    >
      <div>
        <H2>{t('system')}</H2>
        <p className="text-muted">{t('systemText')}</p>
      </div>
      {!fields.length && <p className="text-muted">{t('noSettings')}</p>}
      {fields.map((x) =>
        x.choices ? (
          <Select
            key={x.name}
            label={<bdi>{x.label}</bdi>}
            help={x.help}
            value={f[x.name]}
            onChange={set(x.name)}
            options={(Array.isArray(x.choices) ? x.choices : Object.keys(x.choices)).map((c) => [
              String(c?.value ?? c),
              String(c?.label ?? c),
            ])}
          />
        ) : (
          <div key={x.name}>
            <Input
              label={<bdi>{x.label}</bdi>}
              type={x.secret ? 'password' : 'text'}
              dir="ltr"
              autoComplete="off"
              value={f[x.name]}
              onChange={set(x.name)}
              help={x.help || (x.secret ? t(x.isSet ? 'keyKept' : 'keyMissing') : '')}
            />
            {x.secret && x.isSet && (
              <Checkbox
                label={t('removeSecret')}
                checked={clear.includes(x.name)}
                onChange={(e) => setClear(e.target.checked ? [...clear, x.name] : clear.filter((n) => n !== x.name))}
              />
            )}
          </div>
        ),
      )}
      {fields.length > 0 && (
        <Button type="submit" kind="main" className="self-start" busy={!!busy} disabled={!Object.keys(body).length}>
          {t('save')}
        </Button>
      )}
    </Card>
  );
}
