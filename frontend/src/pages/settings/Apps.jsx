import { useState } from 'react';
import { api } from '../../api/index.js';
import { useLoad } from '../../app/hooks.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, Card, Confirm, H2, Load, Notice, Tile } from '../../ui/index.jsx';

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
        {(apps) => (
          <div className="grid items-start gap-4 md:grid-cols-2">
            {apps.map((p) => (
              <Card as="article" key={p.provider} className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Tile icon="today" tone={p.connected ? 'teal' : 'plain'} />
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
                  <Button className="self-start" icon="today" to="/calendar">
                    {t('openCalendar')}
                  </Button>
                )}
              </Card>
            ))}
          </div>
        )}
      </Load>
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
    </>
  );
}
