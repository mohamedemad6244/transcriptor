import { useState } from 'react';
import { api } from '../../api/index.js';
import { orElse, useLoad } from '../../app/hooks.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useSession } from '../../app/session.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, Card, ColourPicker, Confirm, H2, Input, Select, Switch } from '../../ui/index.jsx';

export default function Workspace() {
  const { t } = usePrefs();
  const { user, access, reload, can } = useSession();
  const w = access.workspace;
  const [run, busy] = useAction();
  const [f, setF] = useState({ name: w.name, color: w.color || '#0b4f4e' });
  const [to, setTo] = useState('');
  const [ask, setAsk] = useState(false);
  const members = useLoad(() => orElse(api.members(), []));
  const owner = members.data?.find((m) => m.id === w.owner_id) ?? (w.owner_id ? { id: w.owner_id, name: w.owner_name } : undefined);
  const save = (body) =>
    run(
      async () => {
        await api.updateWorkspace(body);
        await reload();
      },
      t('saved'),
      Object.keys(body)[0],
    );
  return (
    <>
      <Card
        as="form"
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (f.name.trim()) save({ name: f.name.trim(), color: f.color });
        }}
      >
        <H2>{t('workspace')}</H2>
        <Input label={t('workspaceName')} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} dir="auto" maxLength={80} />
        <ColourPicker value={f.color} onChange={(color) => setF({ ...f, color })} />
        <Button type="submit" kind="main" className="self-start" busy={busy === 'name'} disabled={!f.name.trim()}>
          {t('save')}
        </Button>
      </Card>
      <Card className="flex flex-col gap-4">
        <Switch
          label={t('useOdoo')}
          help={t('useOdooText')}
          checked={!!w.odoo_enabled}
          disabled={!!busy || !can('odooSwitch')}
          onChange={(e) => save({ odoo_enabled: e.target.checked })}
        />
        <Switch
          label={t('managersSeeAll')}
          help={t('managersSeeAllText')}
          checked={!!w.managers_see_all}
          disabled={!!busy}
          onChange={(e) => save({ managers_see_all: e.target.checked })}
        />
      </Card>
      <Card className="flex flex-col gap-4">
        <div>
          <H2>{t('ownership')}</H2>
          <p className="text-muted">{owner ? t('ownerIs', { name: owner.name }) : t('ownershipText')}</p>
        </div>
        <Select
          label={t('newOwner')}
          value={to}
          onChange={(e) => setTo(e.target.value)}
          options={[['', t('choosePerson')], ...(members.data ?? []).filter((m) => m.id !== owner?.id).map((m) => [m.id, m.name])]}
        />
        <Button kind="danger" className="self-start" disabled={!to} onClick={() => setAsk(true)}>
          {t('moveOwnership')}
        </Button>
      </Card>
      {ask && (
        <Confirm
          danger
          title={t('moveOwnership')}
          text={t('moveOwnershipText', { name: members.data.find((m) => String(m.id) === to)?.name, me: user.display_name })}
          action={t('moveOwnership')}
          onClose={() => setAsk(false)}
          onYes={async () => {
            if (
              await run(async () => {
                await api.moveOwnership(+to);
                await reload();
                await members.reload(true);
              }, t('saved'))
            ) {
              setAsk(false);
              setTo('');
            }
          }}
        />
      )}
    </>
  );
}
