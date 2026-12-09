import React, { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Building2, Plus, ShieldCheck, Trash2, Users as UsersIcon } from 'lucide-react';
import PageArtwork from '../../components/ui/PageArtwork';
import UsersPage from '../Users/UsersPage';
import { useI18n } from '../../i18n';
import { User } from '../../types';
import { AddToast } from '../../App';
import {
  accessApi, ActionInfo, DepartmentInfo, Reach, RoleInfo, useAccess, useAccessMutation, useActions, useDepartments,
  useMembers, useRoles,
} from '../../services/access';

type Tab = 'people' | 'roles' | 'departments';
const COLORS = ['#155dfc', '#2b7fff', '#00bc7d', '#fe9a00', '#ff2056', '#8e51ff', '#00a6f4', '#62748e'];
const REACH_LABEL: Record<Reach, string> = {
  own: 'Own only', department: 'My department', heads: 'Departments I head', all: 'Everything',
};

export function TeamTabs({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  const { t } = useI18n();
  const { can } = useAccess();
  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'people', label: t('People'), icon: <UsersIcon className="h-4 w-4" /> },
    ...(can('roles.manage') || can('team.view') ? [
      { id: 'roles' as Tab, label: t('Roles'), icon: <ShieldCheck className="h-4 w-4" /> },
      { id: 'departments' as Tab, label: t('Departments'), icon: <Building2 className="h-4 w-4" /> },
    ] : []),
  ];
  return (
    <div role="tablist" aria-label={t('Team views')} className="team-tabs">
      {tabs.map((item) => (
        <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => onChange(item.id)}>
          {item.icon} {item.label}
        </button>
      ))}
    </div>
  );
}

export default function TeamPage({ me, addToast }: { me: User; addToast: AddToast }) {
  const [params, setParams] = useSearchParams();
  const tab = (['people', 'roles', 'departments'].includes(params.get('tab') || '') ? params.get('tab') : 'people') as Tab;
  const setTab = (next: Tab) => setParams(next === 'people' ? {} : { tab: next }, { replace: true });
  const { can, loading } = useAccess();
  const tabs = <TeamTabs tab={tab} onChange={setTab} />;

  if (tab === 'people') {
    return can('team.manage')
      ? <UsersPage me={me} addToast={addToast} tabs={tabs} members={<MembersPanel addToast={addToast} />} />
      : <TeamShell tabs={tabs} title="People"><MembersPanel addToast={addToast} /></TeamShell>;
  }
  if (loading) return null;
  if (!can('team.view')) return <Navigate to="/" replace />;
  return (
    <TeamShell tabs={tabs} title={tab === 'roles' ? 'Roles' : 'Departments'}>
      {tab === 'roles' ? <RolesPanel addToast={addToast} /> : <DepartmentsPanel addToast={addToast} />}
    </TeamShell>
  );
}

function TeamShell({ tabs, title, children }: { tabs: React.ReactNode; title: string; children: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <div>
      <header className="page-heading">
        <PageArtwork variant="team" />
        <div>
          <h1 className="page-title">{t('Team')}</h1>
          <p className="page-description">{t('People, roles and departments in this workspace.')}</p>
        </div>
      </header>
      {tabs}
      <h2 className="sr-only">{t(title)}</h2>
      {children}
    </div>
  );
}

// ---------- People: role and department per person ----------

function MembersPanel({ addToast }: { addToast: AddToast }) {
  const { t } = useI18n();
  const { can, me, refresh } = useAccess();
  const members = useMembers();
  const roles = useRoles();
  const departments = useDepartments();
  const update = useAccessMutation(
    ({ id, body }: { id: number; body: Parameters<typeof accessApi.updateMember>[1] }) => accessApi.updateMember(id, body),
    [['members'], ['departments'], ['roles']],
  );
  const editable = can('team.manage');
  const save = (id: number, body: Parameters<typeof accessApi.updateMember>[1]) =>
    update.mutate({ id, body }, {
      onSuccess: () => { addToast('success', t('Saved')); refresh(); },
      onError: (e: any) => addToast('error', e.message),
    });

  return (
    <section className="card mb-6 overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-[var(--workspace-line)] px-5 py-4">
        <h2 className="flex-1 text-base font-semibold">{t('Roles and departments')}</h2>
        {me?.workspace && !me.workspace.managers_see_all && (
          <span className="text-xs text-[var(--workspace-muted)]">{t('Managers see only the departments they head (Settings → Access).')}</span>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-neutral-50 text-xs font-semibold text-neutral-600 dark:bg-neutral-800/60 dark:text-neutral-300">
            <tr>
              <th className="px-5 py-2.5 text-start">{t('Person')}</th>
              <th className="px-3 py-2.5 text-start">{t('Department')}</th>
              <th className="px-3 py-2.5 text-start">{t('Role')}</th>
              <th className="px-3 py-2.5 text-start">{t('Head of department')}</th>
              <th className="px-3 py-2.5 text-start">{t('Sees all departments')}</th>
            </tr>
          </thead>
          <tbody>
            {(members.data || []).map((m) => (
              <tr key={m.user_id} className="border-t border-[var(--workspace-line)]">
                <td className="px-5 py-3">
                  <div className="font-semibold">{m.display_name}</div>
                  <div dir="ltr" className="text-xs text-[var(--workspace-muted)]">@{m.username}</div>
                </td>
                <td className="px-3 py-3">
                  <select className="input !h-9 !py-0" disabled={!editable} value={m.department?.id ?? ''}
                    aria-label={t('Department')} onChange={(e) => save(m.user_id, { department_id: Number(e.target.value) })}>
                    {!m.department && <option value="">—</option>}
                    {(departments.data || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </td>
                <td className="px-3 py-3">
                  <select className="input !h-9 !py-0" disabled={!editable} value={m.role?.id ?? ''}
                    aria-label={t('Role')} onChange={(e) => save(m.user_id, { role_id: Number(e.target.value) })}>
                    {(roles.data || []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                </td>
                <td className="px-3 py-3">
                  <input type="checkbox" className="h-4 w-4 accent-blue-600" disabled={!editable} checked={m.is_head}
                    aria-label={t('Head of department')} onChange={(e) => save(m.user_id, { is_head: e.target.checked })} />
                </td>
                <td className="px-3 py-3">
                  <input type="checkbox" className="h-4 w-4 accent-blue-600" disabled={!editable || Boolean(m.role?.is_system)}
                    checked={m.sees_all || Boolean(m.role?.is_system)} aria-label={t('Sees all departments')}
                    onChange={(e) => save(m.user_id, { sees_all: e.target.checked })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------- Roles ----------

function RolesPanel({ addToast }: { addToast: AddToast }) {
  const { t } = useI18n();
  const { can, odooOn, refresh } = useAccess();
  const roles = useRoles();
  const actions = useActions();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draft, setDraft] = useState<RoleInfo | null>(null);
  const editable = can('roles.manage');
  const list = roles.data || [];
  const selected = list.find((r) => r.id === selectedId) || list.find((r) => !r.is_system) || list[0];
  const current = draft && draft.id === selected?.id ? draft : selected;
  const keys = [['roles'], ['members'], ['access-me']];
  const saveRole = useAccessMutation((r: RoleInfo) => r.id ? accessApi.updateRole(r.id, r) : accessApi.createRole(r), keys);
  const createRole = useAccessMutation(() => accessApi.createRole({
    name: t('New role'), color: '#62748e', permissions: { 'meetings.view': 'own', 'meetings.create': true },
  }), keys);
  const deleteRole = useAccessMutation(({ id, moveTo }: { id: number; moveTo?: number }) => accessApi.deleteRole(id, moveTo), keys);
  const [moveTo, setMoveTo] = useState<number | ''>('');

  const groups = (actions.data?.actions || []).reduce<Record<string, ActionInfo[]>>((acc, a) => {
    (acc[a.group] ||= []).push(a);
    return acc;
  }, {});
  const set = (patch: Partial<RoleInfo>) => current && setDraft({ ...current, ...patch });
  const toggle = (a: ActionInfo, on: boolean) => {
    if (!current) return;
    const permissions = { ...current.permissions };
    if (on) permissions[a.key] = a.reach ? 'own' : true; else delete permissions[a.key];
    set({ permissions });
  };
  const locked = !editable || Boolean(current?.is_system);
  const dirty = Boolean(draft && current && draft.id === current.id);

  return (
    <div className="flex flex-wrap items-start gap-4">
      <nav aria-label={t('Roles')} className="card w-full p-2 md:w-64">
        {list.map((r) => (
          <button key={r.id} type="button" onClick={() => { setSelectedId(r.id); setDraft(null); }}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-start ${current?.id === r.id ? 'bg-[var(--workspace-tint)]' : 'hover:bg-neutral-50 dark:hover:bg-neutral-800'}`}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} />
            <span className="min-w-0 flex-1">
              <span className={`block text-sm ${current?.id === r.id ? 'font-bold' : 'font-medium'}`}>{r.name}</span>
              <span className="text-xs text-[var(--workspace-muted)]">{t('{n} people', { n: r.people })}</span>
            </span>
            {r.is_system && <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">{t('System')}</span>}
          </button>
        ))}
        {editable && (
          <button type="button" className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-[var(--workspace-link)] hover:bg-neutral-50 dark:hover:bg-neutral-800"
            onClick={() => createRole.mutate(undefined as never, {
              onSuccess: (r) => { setSelectedId(r.id); setDraft(null); },
              onError: (e: any) => addToast('error', e.message),
            })}>
            <Plus className="h-4 w-4" /> {t('New role')}
          </button>
        )}
      </nav>

      {current && (
        <section className="card min-w-0 flex-[999_1_520px]">
          <div className="grid gap-4 border-b border-[var(--workspace-line)] p-5 sm:grid-cols-[1fr_2fr]">
            <label className="block">
              <span className="label">{t('Name')}</span>
              <input className="input" value={current.name} disabled={!editable} onChange={(e) => set({ name: e.target.value })} />
            </label>
            <label className="block">
              <span className="label">{t('Description')}</span>
              <input className="input" value={current.description} disabled={!editable} onChange={(e) => set({ description: e.target.value })} />
            </label>
            <div className="sm:col-span-2">
              <span className="label">{t('Color')}</span>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button key={c} type="button" disabled={!editable} aria-label={c} aria-pressed={current.color === c}
                    onClick={() => set({ color: c })} className="h-7 w-7 rounded-full"
                    style={{ background: c, boxShadow: current.color === c ? '0 0 0 2px #fff, 0 0 0 4px #155dfc' : undefined }} />
                ))}
              </div>
            </div>
          </div>

          {current.is_system ? (
            <p className="border-b border-[var(--workspace-line)] px-5 py-4 text-sm text-[var(--workspace-muted)]">
              {t('The Admin role always has every action on everything. It cannot be changed or deleted.')}
            </p>
          ) : (
            <label className="flex items-start gap-3 border-b border-[var(--workspace-line)] px-5 py-4">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-blue-600" disabled={locked} checked={current.is_manager}
                onChange={(e) => set({ is_manager: e.target.checked })} />
              <span>
                <span className="block text-sm font-semibold">{t('Manager role')}</span>
                <span className="text-sm text-[var(--workspace-muted)]">{t('Follows the rule "What managers can see" in Settings → Access.')}</span>
              </span>
            </label>
          )}

          {Object.entries(groups).map(([group, items]) => {
            const odooGroup = items.every((a) => a.odoo);
            return (
              <fieldset key={group} className={`border-b border-[var(--workspace-line)] px-5 py-4 ${odooGroup && !odooOn ? 'opacity-60' : ''}`}>
                <legend className="sr-only">{t(group)}</legend>
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex-1 text-xs font-semibold uppercase tracking-wide text-[var(--workspace-muted)]">{t(group)}</span>
                  {odooGroup && !odooOn && (
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                      {t('Odoo is off in this workspace')}
                    </span>
                  )}
                </div>
                {items.map((a) => {
                  const value = current.is_system ? (a.reach ? 'all' : true) : current.permissions[a.key];
                  return (
                    <div key={a.key} className="flex min-h-9 flex-wrap items-center gap-3">
                      <input id={`perm-${a.key}`} type="checkbox" className="h-4 w-4 accent-blue-600" disabled={locked}
                        checked={Boolean(value)} onChange={(e) => toggle(a, e.target.checked)} />
                      <label htmlFor={`perm-${a.key}`} className="flex-1 text-sm">{t(a.label)}</label>
                      {a.reach && value && (
                        <select className="input !h-8 !w-52 !py-0 text-xs" disabled={locked} value={String(value)}
                          aria-label={t('How far: {action}', { action: t(a.label) })}
                          onChange={(e) => set({ permissions: { ...current.permissions, [a.key]: e.target.value as Reach } })}>
                          {(Object.keys(REACH_LABEL) as Reach[]).map((r) => <option key={r} value={r}>{t(REACH_LABEL[r])}</option>)}
                        </select>
                      )}
                    </div>
                  );
                })}
              </fieldset>
            );
          })}

          {editable && !current.is_system && (
            <div className="flex flex-wrap items-center gap-3 rounded-b-2xl bg-neutral-50 px-5 py-4 dark:bg-neutral-800/40">
              <span className="flex-1 text-sm text-[var(--workspace-muted)]">{t('{n} people have this role.', { n: current.people })}</span>
              {current.people > 0 && (
                <select className="input !h-9 !w-44 !py-0 text-sm" value={moveTo} aria-label={t('Move people to')}
                  onChange={(e) => setMoveTo(e.target.value ? Number(e.target.value) : '')}>
                  <option value="">{t('Move people to…')}</option>
                  {list.filter((r) => r.id !== current.id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              )}
              <button type="button" className="btn-ghost text-red-700 dark:text-red-300"
                disabled={deleteRole.isPending || (current.people > 0 && !moveTo)}
                onClick={() => deleteRole.mutate({ id: current.id, moveTo: moveTo || undefined }, {
                  onSuccess: () => { addToast('success', t('Role deleted')); setSelectedId(null); setDraft(null); setMoveTo(''); refresh(); },
                  onError: (e: any) => addToast('error', e.message),
                })}>
                <Trash2 className="h-4 w-4" /> {t('Delete role')}
              </button>
              <button type="button" className="btn-primary" disabled={!dirty || saveRole.isPending}
                onClick={() => saveRole.mutate(current, {
                  onSuccess: () => { addToast('success', t('Role saved')); setDraft(null); refresh(); },
                  onError: (e: any) => addToast('error', e.message),
                })}>
                {t('Save role')}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

// ---------- Departments ----------

function DepartmentsPanel({ addToast }: { addToast: AddToast }) {
  const { t } = useI18n();
  const { can } = useAccess();
  const departments = useDepartments();
  const editable = can('roles.manage');
  const keys = [['departments'], ['members']];
  const create = useAccessMutation((body: { name: string; color: string }) => accessApi.createDepartment(body), keys);
  const update = useAccessMutation(({ id, body }: { id: number; body: { name: string; color: string } }) => accessApi.updateDepartment(id, body), keys);
  const remove = useAccessMutation((id: number) => accessApi.deleteDepartment(id), keys);
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLORS[2]);
  const onError = (e: any) => addToast('error', e.message);

  return (
    <div className="space-y-4">
      {editable && (
        <form className="card flex flex-wrap items-end gap-3 p-4" onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          create.mutate({ name: name.trim(), color }, { onSuccess: () => { setName(''); addToast('success', t('Department added')); }, onError });
        }}>
          <label className="block min-w-[220px] flex-1">
            <span className="label">{t('New department')}</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Finance" />
          </label>
          <div>
            <span className="label">{t('Color')}</span>
            <div className="flex h-10 items-center gap-1.5">
              {COLORS.map((c) => (
                <button key={c} type="button" aria-label={c} aria-pressed={color === c} onClick={() => setColor(c)}
                  className="h-6 w-6 rounded-md" style={{ background: c, boxShadow: color === c ? '0 0 0 2px #fff, 0 0 0 4px #155dfc' : undefined }} />
              ))}
            </div>
          </div>
          <button className="btn-primary" disabled={create.isPending || !name.trim()}><Plus className="h-4 w-4" /> {t('Add department')}</button>
        </form>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {(departments.data || []).map((d) => (
          <DepartmentCard key={d.id} d={d} editable={editable}
            onRename={(n) => update.mutate({ id: d.id, body: { name: n, color: d.color } }, { onError })}
            onDelete={() => remove.mutate(d.id, { onSuccess: () => addToast('success', t('Department deleted')), onError })} />
        ))}
      </div>
    </div>
  );
}

function DepartmentCard({ d, editable, onRename, onDelete }: {
  d: DepartmentInfo; editable: boolean; onRename: (name: string) => void; onDelete: () => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(d.name);
  return (
    <section className="card flex flex-col gap-3 p-5">
      <div className="flex items-center gap-2.5">
        <span className="h-3 w-3 shrink-0 rounded" style={{ background: d.color }} />
        {editable ? (
          <input className="min-w-0 flex-1 bg-transparent text-base font-semibold outline-none focus:underline" value={name}
            aria-label={t('Department name')} onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name.trim() !== d.name && onRename(name.trim())} />
        ) : <h3 className="flex-1 text-base font-semibold">{d.name}</h3>}
        {editable && d.people === 0 && (
          <button type="button" className="icon-btn" aria-label={t('Delete department')} onClick={onDelete}><Trash2 className="h-4 w-4" /></button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--workspace-muted)]">
        {t('Head')}:
        {d.heads.length ? d.heads.map((h) => (
          <span key={h.id} className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs text-sky-800 dark:bg-sky-500/10 dark:text-sky-200">{h.name}</span>
        )) : <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">{t('No head yet')}</span>}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-neutral-100 p-3 dark:bg-neutral-800"><div className="text-xl font-bold">{d.people}</div><div className="text-xs text-[var(--workspace-muted)]">{t('People')}</div></div>
        <div className="rounded-xl bg-neutral-100 p-3 dark:bg-neutral-800"><div className="text-xl font-bold">{d.meetings}</div><div className="text-xs text-[var(--workspace-muted)]">{t('Meetings')}</div></div>
      </div>
    </section>
  );
}
