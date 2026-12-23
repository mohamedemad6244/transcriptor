import { useState } from 'react';
import { api } from '../../api/index.js';
import { orElse, useLoad } from '../../app/hooks.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useAction } from '../../app/toast.jsx';
import {
  Button,
  Checkbox,
  ColourPicker,
  Dialog,
  Dot,
  H2,
  IconButton,
  Input,
  Load,
  Menu,
  Select,
  StateCard,
  Switch,
  Tag,
} from '../../ui/index.jsx';

export default function Roles() {
  const { t, count } = usePrefs();
  const [open, setOpen] = useState(null);
  const load = useLoad(async () => {
    const [roles, groups] = await Promise.all([api.roles(), orElse(api.permissions(), [])]);
    return { roles, groups };
  });
  const done = () => {
    setOpen(null);
    load.reload(true);
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-muted">{t('rolesText')}</p>
        <Button kind="main" icon="plus" disabled={!load.data} onClick={() => setOpen({ edit: {} })}>
          {t('newRole')}
        </Button>
      </div>
      <Load load={load} isEmpty={(d) => !d.roles.length} empty={<StateCard icon="team" title={t('noRoles')} />}>
        {(d) => (
          <>
            <ul className="rounded-lg border border-line bg-card px-4 sm:px-6">
              {d.roles.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 border-t border-line py-3 first:border-0">
                  <Dot color={r.color} />
                  <div className="min-w-0 flex-1 basis-52">
                    <H2>
                      <bdi>{r.name}</bdi>
                    </H2>
                    {r.description && (
                      <p dir="auto" className="text-sm text-muted">
                        {r.description}
                      </p>
                    )}
                  </div>
                  {r.is_manager && <Tag>{t('manager')}</Tag>}
                  {r.members !== undefined && <span className="text-sm text-muted">{count('person', r.members)}</span>}
                  {r.locked ? (
                    <Tag>{t('fixedRole')}</Tag>
                  ) : (
                    <Menu
                      items={[
                        { label: t('edit'), icon: 'edit', onClick: () => setOpen({ edit: r }) },
                        { label: t('delete'), icon: 'bin', danger: true, onClick: () => setOpen({ remove: r }) },
                      ]}
                      trigger={(p) => <IconButton icon="dots" label={t('moreFor', { name: r.name })} {...p} />}
                    />
                  )}
                </li>
              ))}
            </ul>
            {open?.edit && <RoleDialog role={open.edit} groups={d.groups} onClose={() => setOpen(null)} onSaved={done} />}
            {open?.remove && (
              <DeleteRole
                role={open.remove}
                others={d.roles.filter((r) => r.id !== open.remove.id)}
                onClose={() => setOpen(null)}
                onDeleted={done}
              />
            )}
          </>
        )}
      </Load>
    </>
  );
}

function RoleDialog({ role: r, groups, onClose, onSaved }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const [f, setF] = useState({
    name: r.name ?? '',
    description: r.description ?? '',
    color: r.color || '#62748e',
    is_manager: !!r.is_manager,
    permissions: { ...r.permissions },
  });
  const allow = (key, value) => setF({ ...f, permissions: { ...f.permissions, [key]: value } });
  const save = async () =>
    f.name.trim() &&
    (await run(
      () => (r.id ? api.updateRole(r.id, { ...f, name: f.name.trim() }) : api.addRole({ ...f, name: f.name.trim() })),
      t('saved'),
    )) &&
    onSaved();
  return (
    <Dialog
      wide
      title={t(r.id ? 'editRole' : 'newRole')}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" kind="main" busy={!!busy} disabled={!f.name.trim()}>
            {t('save')}
          </Button>
        </>
      }
    >
      <Input label={t('name')} maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} dir="auto" autoFocus />
      <Input
        label={t('description')}
        optional
        value={f.description}
        onChange={(e) => setF({ ...f, description: e.target.value })}
        dir="auto"
      />
      <ColourPicker value={f.color} onChange={(color) => setF({ ...f, color })} />
      <Switch
        label={t('manager')}
        help={t('managerText')}
        checked={f.is_manager}
        onChange={(e) => setF({ ...f, is_manager: e.target.checked })}
      />
      {groups.map((g, i) => (
        <fieldset key={i} className="border-t border-line pt-3">
          <legend className="float-start mb-1 w-full font-semibold">{g.title || t('permissions')}</legend>
          <div className="clear-both grid gap-x-6 sm:grid-cols-2">
            {g.items.map((x) =>
              x.choices ? (
                <Select
                  key={x.key}
                  label={x.label}
                  help={x.help}
                  value={String(f.permissions[x.key] ?? '')}
                  onChange={(e) => allow(x.key, e.target.value)}
                  options={[
                    ['', t('notAllowed')],
                    ...(Array.isArray(x.choices) ? x.choices : Object.keys(x.choices)).map((c) =>
                      typeof c === 'object' ? [c.value ?? c.key, c.label ?? c.value] : [String(c), String(c)],
                    ),
                  ]}
                />
              ) : (
                <Checkbox
                  key={x.key}
                  checked={!!f.permissions[x.key]}
                  onChange={(e) => allow(x.key, e.target.checked)}
                  label={
                    <>
                      <bdi>{x.label}</bdi>
                      {x.help && <span className="block text-sm text-muted">{x.help}</span>}
                    </>
                  }
                />
              ),
            )}
          </div>
        </fieldset>
      ))}
    </Dialog>
  );
}

function DeleteRole({ role: r, others, onClose, onDeleted }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const [to, setTo] = useState('');
  const needed = r.members !== 0;
  return (
    <Dialog
      title={t('deleteRoleAsk')}
      intro={t('deleteRoleText', { name: r.name })}
      onClose={onClose}
      onSubmit={async () => (await run(() => api.deleteRole(r.id, to || undefined), t('deleted'))) && onDeleted()}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" kind="danger" busy={!!busy} disabled={needed && r.members > 0 && !to}>
            {t('delete')}
          </Button>
        </>
      }
    >
      {needed && (
        <Select
          label={t('moveTo')}
          value={to}
          onChange={(e) => setTo(e.target.value)}
          options={[['', t('chooseRole')], ...others.map((x) => [x.id, x.name])]}
        />
      )}
    </Dialog>
  );
}
