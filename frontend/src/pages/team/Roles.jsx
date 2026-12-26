import { useState } from 'react';
import { api } from '../../api/index.js';
import { orElse, useLoad } from '../../app/hooks.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useAction } from '../../app/toast.jsx';
import { Ring } from '../../ui/charts.jsx';
import {
  Button,
  Card,
  Checkbox,
  ColourPicker,
  Dialog,
  Dot,
  H2,
  Icon,
  IconButton,
  Input,
  Load,
  Menu,
  Panel,
  Select,
  StateCard,
  Switch,
  Tag,
} from '../../ui/index.jsx';

export default function Roles() {
  const { t, count, number } = usePrefs();
  const [open, setOpen] = useState(null);
  const load = useLoad(async () => {
    const [roles, groups, members] = await Promise.all([api.roles(), orElse(api.permissions(), []), orElse(api.members(), [])]);
    return { roles, groups, count: (r) => r.members ?? members.filter((m) => m.role_id === r.id).length };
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
            <div className="grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(260px,1fr))]">
              {d.roles.map((r) => {
                const keys = d.groups.flatMap((g) => g.items.map((x) => x.key));
                const yes = keys.filter((k) => allowed(r, k)).length;
                return (
                  <Card
                    as="article"
                    key={r.id}
                    className="flex flex-col gap-3 overflow-clip p-0!"
                    style={{ '--tint': r.color || undefined }}
                  >
                    <span aria-hidden="true" className="tint h-2" />
                    <div className="flex flex-1 flex-col gap-3 px-4 pb-4">
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <H2 className="truncate">
                            <bdi>{r.name}</bdi>
                          </H2>
                          <p className="text-sm text-muted">{count('person', d.count(r))}</p>
                        </div>
                        {!r.locked && (
                          <Menu
                            items={[
                              { label: t('edit'), icon: 'edit', onClick: () => setOpen({ edit: r }) },
                              { label: t('delete'), icon: 'bin', danger: true, onClick: () => setOpen({ remove: r }) },
                            ]}
                            trigger={(p) => <IconButton icon="dots" label={t('moreFor', { name: r.name })} className="-me-2" {...p} />}
                          />
                        )}
                      </div>
                      <p className="line-clamp-3 text-sm text-muted">
                        <bdi>{r.description || t('noDescription')}</bdi>
                      </p>
                      <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-2">
                        {keys.length > 0 && (
                          <>
                            <Ring
                              size={46}
                              width={5}
                              colour={r.color || undefined}
                              value={(yes / keys.length) * 100}
                              label={t('canDo', { n: yes, total: keys.length })}
                            >
                              {number(yes)}
                            </Ring>
                            <span className="flex-1 text-sm/5 text-muted">
                              {t('canDo', { n: number(yes), total: number(keys.length) })}
                            </span>
                          </>
                        )}
                        {r.is_manager && <Tag>{t('manager')}</Tag>}
                        {r.locked && <Tag>{t('fixedRole')}</Tag>}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
            {d.groups.some((g) => g.items.length) && <Matrix roles={d.roles} groups={d.groups} />}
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

// How far an action goes: the values of `reaches` in GET /permissions.
const REACH = { own: 'reachOwn', department: 'reachDepartment', heads: 'reachHeads', all: 'reachAll' };
// Permissions can be true or a level such as "own" or "all".
const allowed = (role, key) => {
  const v = role.permissions[key];
  return !!v && v !== 'none' && v !== 'false';
};
// Who can do what, for all roles next to each other.
function Matrix({ roles, groups }) {
  const { t } = usePrefs();
  return (
    <Panel icon="settings" title={t('whoCan')} text={t('whoCanText')}>
      <div className="relative -mx-1 overflow-x-auto px-1">
        <table className="w-full min-w-[560px] border-collapse">
          <thead>
            <tr>
              <th className="sticky start-0 z-1 bg-card py-2 pe-4 text-start text-sm font-semibold text-muted">{t('permissions')}</th>
              {roles.map((r) => (
                <th key={r.id} className="px-2 py-2 text-center text-sm font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <Dot color={r.color} />
                    <bdi>{r.name}</bdi>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          {groups.map((g, i) => (
            <tbody key={i}>
              {g.title && (
                <tr>
                  <th colSpan={roles.length + 1} className="border-t border-line pt-4 pb-1 text-start font-display text-[15px]">
                    <bdi>{g.title}</bdi>
                  </th>
                </tr>
              )}
              {g.items.map((x) => (
                <tr key={x.key} className="hover:bg-selected">
                  <th
                    className="sticky start-0 z-1 border-t border-line bg-card py-2.5 pe-4 text-start font-normal"
                    title={x.help || undefined}
                  >
                    <bdi>{x.label}</bdi>
                  </th>
                  {roles.map((r) => {
                    const v = r.permissions[x.key];
                    return (
                      <td key={r.id} className="border-t border-line px-2 text-center">
                        {allowed(r, x.key) ? (
                          typeof v === 'string' && v !== 'true' ? (
                            <Tag kind="success">{REACH[v] ? t(REACH[v]) : v}</Tag>
                          ) : (
                            <span
                              className="inline-flex size-7 items-center justify-center rounded-full bg-success-bg text-success"
                              title={t('allowed')}
                            >
                              <Icon name="check" size={14} accent="currentColor" />
                              <span className="sr-only">{t('allowed')}</span>
                            </span>
                          )
                        ) : (
                          <span className="text-muted" title={t('notAllowed')}>
                            <span aria-hidden="true">·</span>
                            <span className="sr-only">{t('notAllowed')}</span>
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </Panel>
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
                  options={[['', t('notAllowed')], ...x.choices.map((c) => [c, t(REACH[c] ?? 'reachOwn')])]}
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
