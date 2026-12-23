import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/index.js';
import { orElse, useLoad } from '../../app/hooks.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, Card, Confirm, Dialog, H2, Icon, Load, Meta, Notice, Select, Switch, Tag } from '../../ui/index.jsx';

const KIND = { done: 'success', completed: 'success', imported: 'success', failed: 'danger', error: 'danger' };
const WORD = {
  done: 'impDone',
  completed: 'impDone',
  imported: 'impDone',
  failed: 'impFailed',
  error: 'impFailed',
  queued: 'impWaiting',
  pending: 'impWaiting',
  running: 'impRunning',
  processing: 'impRunning',
};

export default function Apps() {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const [open, setOpen] = useState(null);
  const load = useLoad(api.platforms);
  const connect = (p) =>
    run(
      async () => {
        const to = new URL(await api.connect(p.provider), location.origin);
        if (!/^https?:$/.test(to.protocol)) throw new Error(t('connectFailed'));
        // The backend sends people back to one address for every app, so remember which app this was.
        sessionStorage.setItem('dawwin-connecting', p.provider);
        location.assign(to);
      },
      '',
      p.provider,
    );
  const again = async () => {
    await load.reload(true);
    setOpen(null);
  };
  return (
    <>
      <p className="text-muted">{t('appsText')}</p>
      <Load load={load}>
        {(apps) =>
          apps.map((p) => (
            <Card as="article" key={p.provider} className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <Icon name="apps" size={24} className="text-link" />
                <div className="min-w-0 flex-1">
                  <H2>{p.name}</H2>
                  <p className="text-sm text-muted">{p.connected ? p.account || t('connected') : t('notConnectedYet')}</p>
                </div>
                {p.connected ? (
                  <Button kind="danger" onClick={() => setOpen({ remove: p })}>
                    {t('disconnect')}
                  </Button>
                ) : (
                  <Button kind="main" busy={busy === p.provider} disabled={!p.available} onClick={() => connect(p)}>
                    {t('connect')}
                  </Button>
                )}
              </div>
              {!p.available && !p.connected && <p className="text-sm text-muted">{t('appNotReady')}</p>}
              {p.error && <Notice kind="danger">{p.error}</Notice>}
              {p.connected && (
                <Switch
                  label={t('automatic')}
                  help={t('automaticText')}
                  checked={!!p.automatic}
                  disabled={!!busy}
                  onChange={(e) =>
                    e.target.checked
                      ? setOpen({ automatic: p })
                      : run(async () => {
                          await api.setAutomatic(p.provider, null);
                          await load.reload(true);
                        }, t('saved'))
                  }
                />
              )}
            </Card>
          ))
        }
      </Load>
      <Imports />
      {open?.remove && (
        <Confirm
          danger
          title={t('disconnectAsk', { name: open.remove.name })}
          text={t('disconnectText')}
          action={t('disconnect')}
          onClose={() => setOpen(null)}
          onYes={async () => (await run(() => api.disconnect(open.remove.provider), t('disconnected'))) && again()}
        />
      )}
      {open?.automatic && <Automatic app={open.automatic} onClose={() => setOpen(null)} onSaved={again} />}
    </>
  );
}

function Automatic({ app, onClose, onSaved }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const projects = useLoad(() => orElse(api.projects(), []));
  const departments = useLoad(() => orElse(api.departments(), []));
  const [f, setF] = useState({ project: '', department: '', diarize: true, insights: true });
  return (
    <Dialog
      title={t('automatic')}
      intro={t('automaticWhere', { name: app.name })}
      onClose={onClose}
      onSubmit={async () =>
        (await run(
          () =>
            api.setAutomatic(app.provider, {
              project_id: f.project ? +f.project : null,
              department_id: f.department ? +f.department : null,
              diarize: f.diarize,
              insights: f.insights,
            }),
          t('saved'),
        )) && onSaved()
      }
      footer={
        <>
          <Button onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" kind="main" busy={!!busy}>
            {t('turnOn')}
          </Button>
        </>
      }
    >
      <Select
        label={t('project')}
        optional
        value={f.project}
        onChange={(e) => setF({ ...f, project: e.target.value })}
        options={[['', t('noProject')], ...(projects.data ?? []).map((p) => [p.id, p.name])]}
      />
      <Select
        label={t('department')}
        optional
        value={f.department}
        onChange={(e) => setF({ ...f, department: e.target.value })}
        options={[['', t('noDepartment')], ...(departments.data ?? []).map((p) => [p.id, p.name])]}
      />
      <Switch
        label={t('findSpeakers')}
        help={t('findSpeakersText')}
        checked={f.diarize}
        onChange={(e) => setF({ ...f, diarize: e.target.checked })}
      />
      <Switch label={t('makeInsights')} checked={f.insights} onChange={(e) => setF({ ...f, insights: e.target.checked })} />
    </Dialog>
  );
}

function Imports() {
  const { t, date } = usePrefs();
  const [run, busy] = useAction();
  const load = useLoad(api.importHistory);
  if (load.error || !load.data?.length) return null;
  return (
    <Card className="flex flex-col gap-3">
      <H2>{t('importHistory')}</H2>
      <ul>
        {load.data.map((j) => (
          <li key={j.id} className="flex flex-wrap items-center gap-3 border-t border-line py-3 first:border-0">
            <div className="min-w-0 flex-1 basis-52">
              {j.meeting_id ? (
                <Link to={`/meetings/${j.meeting_id}`}>
                  <bdi>{j.name}</bdi>
                </Link>
              ) : (
                <b>
                  <bdi>{j.name}</bdi>
                </b>
              )}
              <Meta parts={[date(j.at), j.error]} />
            </div>
            <Tag kind={KIND[j.status] ?? 'neutral'}>{WORD[j.status] ? t(WORD[j.status]) : j.status}</Tag>
            {KIND[j.status] === 'danger' && (
              <Button
                busy={busy === String(j.id)}
                onClick={() =>
                  run(
                    async () => {
                      await api.retryImport(j.id);
                      await load.reload(true);
                    },
                    '',
                    String(j.id),
                  )
                }
              >
                {t('tryAgain')}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
