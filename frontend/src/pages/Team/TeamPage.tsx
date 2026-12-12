import React, { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Building2, ChevronDown, Copy, Plus, ShieldCheck, Trash2, Users as UsersIcon } from 'lucide-react';
import PageArtwork from '../../components/ui/PageArtwork';
import Select from '../../components/ui/Select';
import UsersPage, { PeopleAccess } from '../Users/UsersPage';
import { useI18n } from '../../i18n';
import { Project, User } from '../../types';
import { useQueryClient } from '@tanstack/react-query';
import { useProjects } from '../../hooks/useApi';
import { AddToast } from '../../App';
import {
  accessApi, ActionInfo, DepartmentInfo, MemberInfo, Reach, RoleInfo, useAccess, useAccessMutation, useActions, useDepartments,
  useMembers, useRoles,
} from '../../services/access';

type Tab = 'people' | 'roles' | 'departments';
const COLORS = ['#155dfc', '#2b7fff', '#00bc7d', '#fe9a00', '#ff2056', '#8e51ff', '#00a6f4', '#62748e'];
const REACH_LABEL: Record<Reach, string> = {
  own: 'Only their own', department: 'Their department', heads: 'Departments they head', all: 'Everyone\'s',
};
const REACHES: Reach[] = ['own', 'department', 'heads', 'all'];

// The simple role editor: plain abilities, each switching a group of actions on or off together.
const ABILITIES: { id: string; label: string; hint: string; keys: string[] }[] = [
  { id: 'upload', label: 'Upload and record meetings', hint: 'Add meetings and keep private notes', keys: ['meetings.create', 'notes.use'] },
  { id: 'work', label: 'Work on meetings', hint: 'Rename, export, edit the transcript, make summaries, edit tasks',
    keys: ['meetings.edit', 'meetings.export', 'transcript.edit', 'summary.generate', 'tasks.edit'] },
  { id: 'delete', label: 'Delete meetings', hint: 'Remove meetings for good', keys: ['meetings.delete'] },
  { id: 'share', label: 'Share and manage projects', hint: 'Share links, create and edit projects', keys: ['share.manage', 'projects.manage'] },
  { id: 'odoo', label: 'Use Odoo', hint: 'Send tasks, sync and message people in Odoo', keys: ['odoo.send', 'odoo.sync', 'odoo.message'] },
  { id: 'insights', label: 'Ask, search and digest', hint: 'Project Ask, search across meetings, weekly digest', keys: ['insights.ask', 'insights.search', 'insights.digest'] },
  { id: 'team', label: 'Manage the team', hint: 'Invite people, set roles and departments', keys: ['team.view', 'team.manage', 'roles.manage'] },
  { id: 'settings', label: 'Workspace settings', hint: 'Settings, AI keys, Odoo connection, usage and costs',
    keys: ['workspace.settings', 'workspace.ai', 'workspace.odoo', 'insights.usage'] },
];
const SEE_KEYS = ['meetings.view', 'projects.view'];
const CHANGE_KEYS = ['meetings.edit', 'meetings.delete', 'meetings.export', 'transcript.edit', 'summary.generate', 'tasks.edit', 'share.manage'];

const ALL_ABILITIES = ['upload', 'work', 'delete', 'share', 'odoo', 'insights', 'team', 'settings'];
const TEMPLATES: { id: string; label: string; hint: string; see: Reach; change: Reach; abilities: string[] }[] = [
  { id: 'viewer', label: 'Viewer', hint: 'Reads, searches and asks. Changes nothing.', see: 'all', change: 'own', abilities: ['insights'] },
  { id: 'member', label: 'Member', hint: 'Adds meetings and works on their own.', see: 'all', change: 'own', abilities: ['upload', 'work', 'delete', 'insights'] },
  { id: 'lead', label: 'Team lead', hint: 'Runs their department: works on its meetings, shares, uses Odoo.', see: 'department', change: 'department', abilities: ['upload', 'work', 'delete', 'share', 'odoo', 'insights'] },
  { id: 'manager', label: 'Manager', hint: 'Oversees the departments they head and sees the team.', see: 'heads', change: 'heads', abilities: ['upload', 'work', 'delete', 'share', 'odoo', 'insights', 'teamview'] },
  { id: 'wsadmin', label: 'Workspace admin', hint: 'Can do everything, including settings.', see: 'all', change: 'all', abilities: ALL_ABILITIES },
];

function buildPermissions(see: Reach, change: Reach, abilities: string[]): Record<string, Reach | true> {
  const out: Record<string, Reach | true> = { 'meetings.view': see, 'projects.view': see };
  const reachKeys = new Set(CHANGE_KEYS);
  for (const a of ABILITIES.filter((x) => abilities.includes(x.id))) {
    for (const key of a.keys) out[key] = reachKeys.has(key) ? change : true;
  }
  if (abilities.includes('team')) out['team.view'] = true;
  if (abilities.includes('teamview')) out['team.view'] = true;
  return out;
}

function reachOf(perms: Record<string, Reach | true>, keys: string[], fallback: Reach): Reach {
  const found = keys.map((k) => perms[k]).find((v) => typeof v === 'string');
  return (found as Reach) || fallback;
}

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
      ? <PeopleTable me={me} addToast={addToast} tabs={tabs} />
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

// ---------- People: department and role per person ----------

/** The one people table: accounts (status, password, Odoo) plus role and departments in this workspace. */
function PeopleTable({ me, addToast, tabs }: { me: User; addToast: AddToast; tabs: React.ReactNode }) {
  const { t } = useI18n();
  const { refresh } = useAccess();
  const members = useMembers();
  const roles = useRoles();
  const departments = useDepartments();
  const update = useAccessMutation(
    ({ id, body }: { id: number; body: Parameters<typeof accessApi.updateMember>[1] }) => accessApi.updateMember(id, body),
    [['members'], ['departments'], ['roles'], ['users']],
  );
  const save = (id: number, body: Parameters<typeof accessApi.updateMember>[1]) =>
    update.mutate({ id, body }, {
      onSuccess: () => { addToast('success', t('Saved')); refresh(); },
      onError: (e: any) => addToast('error', e.message),
    });
  const byUser = new Map((members.data || []).map((m) => [m.user_id, m]));
  const roleOptions = (roles.data || []).map((r) => ({ value: String(r.id), label: r.name }));
  const access: PeopleAccess = {
    roleOptions,
    roleOf: (id) => String(byUser.get(id)?.role?.id ?? ''),
    role: (id) => {
      const m = byUser.get(id);
      if (!m) return <span className="text-xs text-[var(--workspace-muted)]">{t('Not in this workspace')}</span>;
      return (
        <Select className="w-40" size="sm" ariaLabel={t('Role')} disabled={id === me.id} value={String(m.role?.id ?? '')}
          placeholder={t('Role')} options={roleOptions} onChange={(v) => save(id, { role_id: Number(v) })} />
      );
    },
    departments: (id) => {
      const m = byUser.get(id);
      return m ? <MemberDepartments m={m} editable departments={departments.data || []} onSave={(body) => save(id, body)} /> : null;
    },
  };
  return <UsersPage me={me} addToast={addToast} tabs={tabs} access={access} />;
}

function MembersPanel({ addToast }: { addToast: AddToast }) {
  const { t } = useI18n();
  const { can, refresh } = useAccess();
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
      <div className="border-b border-[var(--workspace-line)] px-5 py-4">
        <h2 className="text-base font-semibold">{t('Who is in which department, with which role')}</h2>
        <p className="mt-0.5 text-sm text-[var(--workspace-muted)]">{t('A person can be in several departments. ★ makes them head of that department. Changes save at once.')}</p>
      </div>
      <ul>
        {(members.data || []).map((m) => (
          <MemberRow key={m.user_id} m={m} editable={editable} roles={roles.data || []} departments={departments.data || []}
            onSave={(body) => save(m.user_id, body)} />
        ))}
      </ul>
    </section>
  );
}

type DeptChoice = { id: number; is_head: boolean };
const asChoices = (m: MemberInfo): DeptChoice[] => (m.departments || []).map((d) => ({ id: d.id, is_head: d.is_head }));

function MemberRow({ m, editable, roles, departments, onSave }: {
  m: MemberInfo; editable: boolean; roles: RoleInfo[]; departments: DepartmentInfo[];
  onSave: (body: Parameters<typeof accessApi.updateMember>[1]) => void;
}) {
  const { t } = useI18n();
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--workspace-line)] px-5 py-3 first:border-t-0">
      <div className="min-w-[160px] flex-1">
        <div className="font-semibold">{m.display_name}</div>
        <div dir="ltr" className="text-xs text-[var(--workspace-muted)]">@{m.username}</div>
      </div>
      <Select className="w-40" size="sm" ariaLabel={t('Role')} disabled={!editable} value={String(m.role?.id ?? '')}
        placeholder={t('Role')} options={roles.map((r) => ({ value: String(r.id), label: r.name }))}
        onChange={(v) => onSave({ role_id: Number(v) })} />
      <div className="min-w-[260px] flex-[2]">
        <MemberDepartments m={m} editable={editable} departments={departments} onSave={onSave} />
      </div>
    </li>
  );
}

/** Department chips for one person: ★ = head there, × = leave, "+ Department" = join another. */
function MemberDepartments({ m, editable, departments, onSave }: {
  m: MemberInfo; editable: boolean; departments: DepartmentInfo[];
  onSave: (body: Parameters<typeof accessApi.updateMember>[1]) => void;
}) {
  const { t } = useI18n();
  const isAdmin = Boolean(m.role?.is_system);
  const mine = asChoices(m);
  const setDepartments = (next: DeptChoice[]) => onSave({ departments: next });
  const free = departments.filter((d) => !mine.some((x) => x.id === d.id));
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5" aria-label={t('Departments')}>
        {(m.departments || []).map((d) => (
          <span key={d.id} className={`inline-flex items-center gap-1 rounded-full border py-0.5 ps-2.5 pe-1 text-xs font-medium ${
            d.is_head ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100'
              : 'border-[var(--workspace-line)] bg-[var(--workspace-tint)]'}`}>
            <span className="h-2 w-2 rounded-full" style={{ background: d.color }} />
            {d.name}
            <button type="button" disabled={!editable} title={d.is_head ? t('Head of this department. Click to make a member.') : t('Member. Click to make head of this department.')}
              aria-pressed={d.is_head} aria-label={t('Head of {name}', { name: d.name })}
              onClick={() => setDepartments(mine.map((x) => x.id === d.id ? { ...x, is_head: !x.is_head } : x))}
              className={`rounded-full px-1 text-sm leading-none ${d.is_head ? 'text-amber-500' : 'text-neutral-300 hover:text-amber-500 dark:text-neutral-600'}`}>★</button>
            {editable && (
              <button type="button" aria-label={t('Remove from {name}', { name: d.name })}
                onClick={() => setDepartments(mine.filter((x) => x.id !== d.id))}
                className="rounded-full px-1 leading-none text-neutral-400 hover:bg-black/5 hover:text-red-600">×</button>
            )}
          </span>
        ))}
        {!m.departments?.length && <span className="text-xs text-[var(--workspace-muted)]">{t('No department')}</span>}
        {editable && free.length > 0 && (
          <Select className="w-40" size="sm" ariaLabel={t('Add a department')} value="" placeholder={t('+ Department')}
            options={free.map((d) => ({ value: String(d.id), label: d.name }))}
            onChange={(v) => v && setDepartments([...mine, { id: Number(v), is_head: false }])} />
        )}
      </div>
      {m.role?.is_manager && !isAdmin && (
        <label className="flex items-center gap-2 text-xs text-[var(--workspace-muted)]">
          <input type="checkbox" className="h-3.5 w-3.5 accent-blue-600" disabled={!editable} checked={m.sees_all}
            onChange={(e) => onSave({ sees_all: e.target.checked })} />
          {t('Can also see other departments')}
        </label>
      )}
    </div>
  );
}

// ---------- Roles: two questions and a few switches ----------

function RolesPanel({ addToast }: { addToast: AddToast }) {
  const { t } = useI18n();
  const { can, refresh } = useAccess();
  const roles = useRoles();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draft, setDraft] = useState<RoleInfo | null>(null);
  const [creating, setCreating] = useState(false);
  const editable = can('roles.manage');
  const list = roles.data || [];
  const selected = list.find((r) => r.id === selectedId) || list.find((r) => !r.is_system) || list[0];
  const current = draft && draft.id === selected?.id ? draft : selected;
  const keys = [['roles'], ['members'], ['access-me']];
  const saveRole = useAccessMutation((r: RoleInfo) => accessApi.updateRole(r.id, r), keys);
  const createRole = useAccessMutation((r: Partial<RoleInfo>) => accessApi.createRole(r), keys);
  const deleteRole = useAccessMutation(({ id, moveTo }: { id: number; moveTo?: number }) => accessApi.deleteRole(id, moveTo), keys);
  const [moveTo, setMoveTo] = useState<number | ''>('');
  const dirty = Boolean(draft && current && draft.id === current.id);
  const onError = (e: any) => addToast('error', e.message);
  const freeName = (base: string) => {
    if (!list.some((r) => r.name === base)) return base;
    for (let n = 2; ; n++) if (!list.some((r) => r.name === `${base} ${n}`)) return `${base} ${n}`;
  };
  const created = (r: RoleInfo) => { setSelectedId(r.id); setDraft(null); setCreating(false); addToast('success', t('Role added')); };

  const create = (name: string, tpl: typeof TEMPLATES[number]) => createRole.mutate({
    name: freeName(name.trim() || t(tpl.label)), description: t(tpl.hint), color: COLORS[list.length % COLORS.length],
    is_manager: tpl.change !== 'own', permissions: buildPermissions(tpl.see, tpl.change, tpl.abilities),
  }, { onSuccess: created, onError });
  const duplicate = (r: RoleInfo) => createRole.mutate({
    name: freeName(t('Copy of {name}', { name: r.name })), description: r.description, color: COLORS[list.length % COLORS.length],
    is_manager: r.is_manager, permissions: r.permissions,
  }, { onSuccess: created, onError });

  return (
    <div className="flex flex-wrap items-start gap-4">
      <nav aria-label={t('Roles')} className="card w-full p-2 md:w-64">
        {list.map((r) => (
          <button key={r.id} type="button" onClick={() => { setSelectedId(r.id); setDraft(null); setCreating(false); }}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-start ${!creating && current?.id === r.id ? 'bg-[var(--workspace-tint)]' : 'hover:bg-neutral-50 dark:hover:bg-neutral-800'}`}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{r.name}</span>
              <span className="text-xs text-[var(--workspace-muted)]">{t('{n} people', { n: r.people })}</span>
            </span>
          </button>
        ))}
        {editable && (
          <button type="button" onClick={() => setCreating(true)}
            className={`mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-[var(--workspace-link)] ${creating ? 'bg-[var(--workspace-tint)]' : 'hover:bg-neutral-50 dark:hover:bg-neutral-800'}`}>
            <Plus className="h-4 w-4" /> {t('New role')}
          </button>
        )}
      </nav>

      <div className="min-w-0 flex-[999_1_520px] space-y-4">
        {creating ? (
          <NewRole busy={createRole.isPending} onCreate={create} onCancel={() => setCreating(false)} />
        ) : current && (
          <>
            <RoleEditor key={current.id} role={current} editable={editable} onChange={setDraft}
              onDuplicate={editable && !current.is_system ? () => duplicate(current) : undefined} />
            {editable && !current.is_system && (
              <div className="card flex flex-wrap items-center gap-3 px-5 py-4">
                {current.people > 0 && (
                  <Select className="w-60" size="sm" ariaLabel={t('Move people to')} value={String(moveTo)}
                    placeholder={t('To delete: move its people to…')}
                    options={list.filter((r) => r.id !== current.id).map((r) => ({ value: String(r.id), label: r.name }))}
                    onChange={(v) => setMoveTo(v ? Number(v) : '')} />
                )}
                <button type="button" className="btn-ghost text-red-700 dark:text-red-300"
                  disabled={deleteRole.isPending || (current.people > 0 && !moveTo)}
                  onClick={() => deleteRole.mutate({ id: current.id, moveTo: moveTo || undefined }, {
                    onSuccess: () => { addToast('success', t('Role deleted')); setSelectedId(null); setDraft(null); setMoveTo(''); refresh(); },
                    onError,
                  })}>
                  <Trash2 className="h-4 w-4" /> {t('Delete role')}
                </button>
                <span className="flex-1" />
                {dirty && <button type="button" className="btn-ghost" onClick={() => setDraft(null)}>{t('Undo changes')}</button>}
                <button type="button" className="btn-primary" disabled={!dirty || saveRole.isPending || !current.name.trim()}
                  onClick={() => saveRole.mutate(current, {
                    onSuccess: () => { addToast('success', t('Role saved')); setDraft(null); refresh(); },
                    onError,
                  })}>
                  {current.people > 0 ? t('Save · changes {n} people', { n: current.people }) : t('Save role')}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** Step 1 of a new role: pick the closest ready role, name it, create. */
function NewRole({ busy, onCreate, onCancel }: { busy: boolean; onCreate: (name: string, tpl: typeof TEMPLATES[number]) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const [pick, setPick] = useState(TEMPLATES[1]);
  const [name, setName] = useState('');
  return (
    <form className="card p-5" onSubmit={(e) => { e.preventDefault(); onCreate(name, pick); }}>
      <h3 className="text-base font-semibold">{t('What kind of role?')}</h3>
      <p className="mb-4 text-sm text-[var(--workspace-muted)]">{t('Pick the closest one. You can change anything after.')}</p>
      <div role="radiogroup" className="grid gap-2.5 sm:grid-cols-2">
        {TEMPLATES.map((tpl) => (
          <button key={tpl.id} type="button" role="radio" aria-checked={pick.id === tpl.id} onClick={() => setPick(tpl)}
            className={`rounded-xl border p-3.5 text-start transition ${pick.id === tpl.id ? 'border-blue-600 bg-[var(--workspace-tint)] ring-2 ring-blue-600/20' : 'border-[var(--workspace-line)] hover:border-blue-400'}`}>
            <span className="block font-semibold">{t(tpl.label)}</span>
            <span className="mt-0.5 block text-xs text-[var(--workspace-muted)]">{t(tpl.hint)}</span>
          </button>
        ))}
      </div>
      <label className="mt-4 block">
        <span className="label">{t('Name')}</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t(pick.label)} />
      </label>
      <RoleSummary name={name.trim() || t(pick.label)} perms={buildPermissions(pick.see, pick.change, pick.abilities)} />
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onCancel}>{t('Cancel')}</button>
        <button className="btn-primary" disabled={busy}><Plus className="h-4 w-4" /> {t('Create role')}</button>
      </div>
    </form>
  );
}

const SEE_PHRASE: Record<Reach, string> = {
  own: 'only their own meetings', department: 'the meetings of their department',
  heads: 'the meetings of the departments they head', all: 'all meetings',
};

/** The role in one or two plain sentences, updated as you change it. */
function RoleSummary({ name, perms, admin }: { name: string; perms: Record<string, Reach | true>; admin?: boolean }) {
  const { t } = useI18n();
  if (admin) return <p className="mt-4 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-sm dark:border-blue-500/20 dark:bg-blue-500/10">{t('{name} can do everything in this workspace.', { name })}</p>;
  const see = reachOf(perms, SEE_KEYS, 'own');
  const change = reachOf(perms, CHANGE_KEYS, 'own');
  const on = ABILITIES.filter((a) => a.keys.some((k) => perms[k]));
  const off = ABILITIES.filter((a) => !a.keys.some((k) => perms[k]));
  const changes = on.some((a) => ['work', 'delete', 'share'].includes(a.id));
  return (
    <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-sm leading-6 dark:border-blue-500/20 dark:bg-blue-500/10">
      <p>
        <b>{name}</b>{' '}
        {changes && see !== change
          ? t('sees {see} and changes {change}.', { see: t(SEE_PHRASE[see]), change: t(SEE_PHRASE[change]) })
          : changes ? t('sees and changes {see}.', { see: t(SEE_PHRASE[see]) })
            : t('sees {see} but changes nothing.', { see: t(SEE_PHRASE[see]) })}
      </p>
      {on.length > 0 && <p><span className="font-semibold text-emerald-700 dark:text-emerald-300">{t('Can:')}</span> {on.map((a) => t(a.label)).join(t(', '))}</p>}
      {off.length > 0 && <p><span className="font-semibold text-neutral-500">{t('Cannot:')}</span> {off.map((a) => t(a.label)).join(t(', '))}</p>}
    </div>
  );
}

function RoleEditor({ role, editable, onChange, onDuplicate }: {
  role: RoleInfo; editable: boolean; onChange: (r: RoleInfo) => void; onDuplicate?: () => void;
}) {
  const { t } = useI18n();
  const { odooOn } = useAccess();
  const actions = useActions();
  const [advanced, setAdvanced] = useState(false);
  const locked = !editable || role.is_system;
  const perms = role.is_system
    ? Object.fromEntries((actions.data?.actions || []).map((a) => [a.key, a.reach ? 'all' : true])) as Record<string, Reach | true>
    : role.permissions;
  const see = reachOf(perms, SEE_KEYS, 'own');
  const change = reachOf(perms, CHANGE_KEYS, 'own');
  const [split, setSplit] = useState(see !== change);

  const setPerms = (permissions: Record<string, Reach | true>, changeReach = change) =>
    onChange({ ...role, permissions, is_manager: changeReach !== 'own' });
  const setReach = (which: 'both' | 'see' | 'change', reach: Reach) => {
    const next = { ...perms };
    if (which !== 'change') for (const k of SEE_KEYS) next[k] = reach;
    if (which !== 'see') for (const k of CHANGE_KEYS) if (next[k]) next[k] = reach;
    setPerms(next, which === 'see' ? change : reach);
  };
  const abilityState = (keys: string[]) => {
    const n = keys.filter((k) => perms[k]).length;
    return n === 0 ? 'off' : n === keys.length ? 'on' : 'some';
  };
  const toggleAbility = (keys: string[], on: boolean) => {
    const next = { ...perms };
    for (const k of keys) {
      if (on) next[k] = CHANGE_KEYS.includes(k) ? change : true; else delete next[k];
    }
    setPerms(next);
  };

  return (
    <section className="card">
      <div className="flex flex-wrap items-end gap-3 border-b border-[var(--workspace-line)] p-5">
        <label className="block min-w-[180px] flex-1">
          <span className="label">{t('Name')}</span>
          <input className="input" value={role.name} disabled={locked} onChange={(e) => onChange({ ...role, name: e.target.value })} />
        </label>
        {onDuplicate && (
          <button type="button" className="btn-secondary" onClick={onDuplicate}>
            <Copy className="h-4 w-4" /> {t('Duplicate')}
          </button>
        )}
      </div>

      {role.is_system ? (
        <div className="px-5 pb-5"><RoleSummary name={role.name} perms={perms} admin /></div>
      ) : (
        <>
          <div className="border-b border-[var(--workspace-line)] p-5">
            {split ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <ReachQuestion label={t('Whose meetings can they see?')} value={see} disabled={locked} onChange={(r) => setReach('see', r)} />
                <ReachQuestion label={t('Whose meetings can they change?')} value={change} disabled={locked} onChange={(r) => setReach('change', r)} />
              </div>
            ) : (
              <ReachQuestion label={t('Whose meetings?')} value={see} disabled={locked} onChange={(r) => setReach('both', r)} wide />
            )}
            {!locked && (
              <button type="button" className="mt-2 text-xs font-medium text-[var(--workspace-link)] hover:underline"
                onClick={() => { if (split) setReach('both', see); setSplit(!split); }}>
                {split ? t('Use the same for seeing and changing') : t('They can see more than they can change')}
              </button>
            )}
          </div>
          <div className="grid gap-2 p-5 sm:grid-cols-2">
            {ABILITIES.map((a) => {
              const state = abilityState(a.keys);
              const off = a.id === 'odoo' && !odooOn;
              return (
                <label key={a.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--workspace-line)] p-3 ${state !== 'off' ? 'bg-[var(--workspace-tint)]' : ''} ${off ? 'opacity-60' : ''}`}>
                  <input type="checkbox" role="switch" className="mt-0.5 h-4 w-4 accent-blue-600" disabled={locked}
                    checked={state !== 'off'} ref={(el) => { if (el) el.indeterminate = state === 'some'; }}
                    onChange={(e) => toggleAbility(a.keys, e.target.checked)} />
                  <span>
                    <span className="block text-sm font-semibold">{t(a.label)}</span>
                    <span className="text-xs text-[var(--workspace-muted)]">{off ? t('Odoo is off in this workspace') : t(a.hint)}</span>
                  </span>
                </label>
              );
            })}
          </div>
          <div className="px-5 pb-5"><RoleSummary name={role.name || t('This role')} perms={perms} /></div>
        </>
      )}

      <div className="border-t border-[var(--workspace-line)]">
        <button type="button" onClick={() => setAdvanced(!advanced)} aria-expanded={advanced}
          className="flex w-full items-center gap-2 px-5 py-3 text-sm font-medium text-[var(--workspace-muted)] hover:text-[var(--workspace-link)]">
          <ChevronDown className={`h-4 w-4 transition-transform ${advanced ? 'rotate-180' : ''}`} /> {t('Advanced: every single permission')}
        </button>
        {advanced && <AdvancedPermissions perms={perms} locked={locked} actions={actions.data?.actions || []}
          onChange={(permissions) => setPerms(permissions)} />}
      </div>
    </section>
  );
}

function ReachQuestion({ label, value, disabled, onChange, wide }: { label: string; value: Reach; disabled: boolean; onChange: (r: Reach) => void; wide?: boolean }) {
  const { t } = useI18n();
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className={`grid gap-1.5 ${wide ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2'}`}>
        {REACHES.map((r) => (
          <button key={r} type="button" disabled={disabled} aria-pressed={value === r} onClick={() => onChange(r)}
            className={`rounded-lg border px-2.5 py-2 text-sm ${value === r ? 'border-blue-600 bg-blue-600 font-semibold text-white' : 'border-[var(--workspace-line)] hover:bg-[var(--workspace-tint)]'}`}>
            {t(REACH_LABEL[r])}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function AdvancedPermissions({ perms, locked, actions, onChange }: {
  perms: Record<string, Reach | true>; locked: boolean; actions: ActionInfo[]; onChange: (p: Record<string, Reach | true>) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="space-y-1 px-5 pb-5">
      {actions.map((a) => {
        const value = perms[a.key];
        return (
          <div key={a.key} className="flex min-h-9 flex-wrap items-center gap-3">
            <input id={`perm-${a.key}`} type="checkbox" className="h-4 w-4 accent-blue-600" disabled={locked} checked={Boolean(value)}
              onChange={(e) => { const next = { ...perms }; if (e.target.checked) next[a.key] = a.reach ? 'own' : true; else delete next[a.key]; onChange(next); }} />
            <label htmlFor={`perm-${a.key}`} className="flex-1 text-sm">{t(a.label)} <span className="text-xs text-[var(--workspace-muted)]">· {t(a.group)}</span></label>
            {a.reach && value && (
              <Select className="w-48" size="sm" ariaLabel={t(a.label)} disabled={locked} value={String(value)}
                options={REACHES.map((r) => ({ value: r, label: t(REACH_LABEL[r]) }))}
                onChange={(v) => onChange({ ...perms, [a.key]: v as Reach })} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---------- Departments: a name, and who leads it ----------

function DepartmentsPanel({ addToast }: { addToast: AddToast }) {
  const { t } = useI18n();
  const { can, refresh } = useAccess();
  const departments = useDepartments();
  const members = useMembers();
  const projects = useProjects();
  const queryClient = useQueryClient();
  const editable = can('roles.manage');
  const canProjects = editable || can('projects.manage');
  const keys = [['departments'], ['members']];
  const create = useAccessMutation((body: { name: string; color: string }) => accessApi.createDepartment(body), keys);
  const update = useAccessMutation(({ id, body }: { id: number; body: { name: string; color: string } }) => accessApi.updateDepartment(id, body), keys);
  const remove = useAccessMutation((id: number) => accessApi.deleteDepartment(id), keys);
  const setMember = useAccessMutation(
    ({ id, body }: { id: number; body: Parameters<typeof accessApi.updateMember>[1] }) => accessApi.updateMember(id, body), keys);
  const [name, setName] = useState('');
  const onError = (e: any) => addToast('error', e.message);
  const list = departments.data || [];

  return (
    <div className="space-y-4">
      {editable && (
        <form className="card flex flex-wrap items-center gap-3 p-4" onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          create.mutate({ name: name.trim(), color: COLORS[list.length % COLORS.length] },
            { onSuccess: () => { setName(''); addToast('success', t('Department added')); }, onError });
        }}>
          <input className="input min-w-[220px] flex-1" value={name} onChange={(e) => setName(e.target.value)}
            placeholder={t('New department, e.g. Finance')} aria-label={t('New department')} />
          <button className="btn-primary" disabled={create.isPending || !name.trim()}><Plus className="h-4 w-4" /> {t('Add')}</button>
        </form>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((d) => (
          <DepartmentCard key={d.id} d={d} editable={editable} members={members.data || []} projects={projects.data || []}
            canProjects={canProjects}
            onProjects={(projectId, add) => {
              const p = (projects.data || []).find((x) => x.id === projectId);
              if (!p) return;
              const now = (p.departments || []).map((x) => x.id);
              const next = add ? [...now, d.id] : now.filter((x) => x !== d.id);
              accessApi.setProjectTeams(projectId, next)
                .then(() => { addToast('success', t('Saved')); queryClient.invalidateQueries({ queryKey: ['projects'] });
                  queryClient.invalidateQueries({ queryKey: ['departments'] }); })
                .catch((e: Error) => addToast('error', t('Save failed'), e.message));
            }}
            onRename={(n) => update.mutate({ id: d.id, body: { name: n, color: d.color } }, { onError })}
            onDelete={() => remove.mutate(d.id, { onSuccess: () => addToast('success', t('Department deleted')), onError })}
            onSet={(userId, isHead) => {
              const person = (members.data || []).find((m) => m.user_id === userId);
              if (!person) return;
              const mine = asChoices(person);
              const next = isHead === null ? mine.filter((x) => x.id !== d.id)
                : mine.some((x) => x.id === d.id) ? mine.map((x) => x.id === d.id ? { ...x, is_head: isHead } : x)
                  : [...mine, { id: d.id, is_head: isHead }];
              setMember.mutate({ id: userId, body: { departments: next } },
                { onSuccess: () => { addToast('success', t('Saved')); refresh(); }, onError });
            }} />
        ))}
      </div>
    </div>
  );
}

function DepartmentCard({ d, editable, members, projects, canProjects, onProjects, onRename, onDelete, onSet }: {
  d: DepartmentInfo; editable: boolean; members: MemberInfo[]; onRename: (name: string) => void; onDelete: () => void;
  projects: Project[]; canProjects: boolean; onProjects: (projectId: number, add: boolean) => void;
  /** isHead: true = head, false = member, null = remove from this department */
  onSet: (userId: number, isHead: boolean | null) => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(d.name);
  const inDept = members.filter((m) => (m.departments || []).some((x) => x.id === d.id));
  const heads = inDept.filter((m) => m.departments.some((x) => x.id === d.id && x.is_head));
  const plain = inDept.filter((m) => !heads.includes(m));
  const outside = members.filter((m) => !inDept.includes(m));
  const chip = (m: MemberInfo, head: boolean) => (
    <span key={m.user_id} className={`inline-flex items-center gap-1 rounded-full py-0.5 ps-2.5 pe-1 text-xs ${head
      ? 'bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-100' : 'bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'}`}>
      {head && <span className="text-amber-500">★</span>}{m.display_name}
      {editable && <button type="button" aria-label={t('Remove from {name}', { name: d.name })} onClick={() => onSet(m.user_id, null)}
        className="rounded-full px-1 hover:bg-black/5 hover:text-red-600">×</button>}
    </span>
  );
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
      <p className="text-sm text-[var(--workspace-muted)]">{t(d.people === 1 ? '1 person' : '{n} people', { n: d.people })} · {t(d.meetings === 1 ? '1 meeting' : '{n} meetings', { n: d.meetings })}</p>
      <div>
        <span className="label">{t('Heads')}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {heads.map((m) => chip(m, true))}
          {!heads.length && <span className="text-xs text-amber-700 dark:text-amber-300">{t('No head yet')}</span>}
          {editable && (inDept.length > heads.length || outside.length > 0) && (
            <Select className="w-36" size="sm" ariaLabel={t('Add a head')} value="" placeholder={t('+ Head')}
              options={[...plain, ...outside].map((m) => ({ value: String(m.user_id), label: m.display_name }))}
              onChange={(v) => v && onSet(Number(v), true)} />
          )}
        </div>
      </div>
      <div>
        <span className="label">{t('Members')}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {plain.map((m) => chip(m, false))}
          {!plain.length && <span className="text-xs text-[var(--workspace-muted)]">—</span>}
          {editable && outside.length > 0 && (
            <Select className="w-36" size="sm" ariaLabel={t('Add a member')} value="" placeholder={t('+ Member')}
              options={outside.map((m) => ({ value: String(m.user_id), label: m.display_name }))}
              onChange={(v) => v && onSet(Number(v), false)} />
          )}
        </div>
      </div>
      <div>
        <span className="label">{t('Projects')}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {(d.projects || []).map((p) => (
            <span key={p.id} className="inline-flex items-center gap-1 rounded-full bg-blue-50 py-0.5 ps-2.5 pe-1 text-xs text-blue-800 dark:bg-blue-500/10 dark:text-blue-200">
              {p.name}
              {canProjects && <button type="button" aria-label={t('Remove from {name}', { name: p.name })} onClick={() => onProjects(p.id, false)}
                className="rounded-full px-1 hover:bg-black/5 hover:text-red-600">×</button>}
            </span>
          ))}
          {!(d.projects || []).length && <span className="text-xs text-[var(--workspace-muted)]">{t('No project yet')}</span>}
          {canProjects && projects.some((p) => !(d.projects || []).some((x) => x.id === p.id)) && (
            <Select className="w-36" size="sm" ariaLabel={t('Add a project')} value="" placeholder={t('+ Project')}
              options={projects.filter((p) => !(d.projects || []).some((x) => x.id === p.id)).map((p) => ({ value: String(p.id), label: p.name }))}
              onChange={(v) => v && onProjects(Number(v), true)} />
          )}
        </div>
      </div>
    </section>
  );
}
