import { useState } from 'react';
import { api } from '../../api/index.js';
import { orElse, useLoad } from '../../app/hooks.js';
import { health, isOpen } from '../../app/insight.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useSession } from '../../app/session.jsx';
import { HealthBar } from '../../ui/charts.jsx';
import { Avatar, Button, Card, Input, Load, Select, StateCard, Tag } from '../../ui/index.jsx';
import Stat, { Stats } from '../Stat.jsx';
import AddPerson from './AddPerson.jsx';
import Person from './Person.jsx';

export const isPaused = (u) => !!u?.hold_until && new Date(u.hold_until) > new Date();

// Members carry the role and departments. Accounts carry status and last sign in, and only admins may read them.
// manage: GET /auth/users needs team.manage. ownerId: GET /members does not mark the owner, /access/me does.
export async function readPeople(manage, ownerId) {
  const [members, users, roles, departments, tasks] = await Promise.all([
    api.members(),
    manage ? orElse(api.users(), []) : [],
    orElse(api.roles(), []),
    orElse(api.departments(), []),
    orElse(api.tasks(), []),
  ]);
  const people = members.map((m) => {
    const account = users.find((u) => u.id === m.id) ?? null;
    const role = roles.find((r) => r.id === m.role_id);
    return {
      ...m,
      is_owner: m.id === ownerId,
      account,
      role_name: m.role_name || role?.name || '',
      role_color: role?.color || '',
      tasks: tasks.filter(
        (x) => (account?.odoo_user_id && x.owner_odoo_user_id === account.odoo_user_id) || (x.owner && x.owner === m.name),
      ),
      departments: m.departments.map((d) => ({ ...d, name: d.name || departments.find((y) => y.id === d.id)?.name || '' })),
    };
  });
  return { people, roles, departments, admin: users.length > 0 };
}

export default function People() {
  const { t } = usePrefs();
  const { user, can, access } = useSession();
  const manage = can('managePeople');
  const [f, setF] = useState({ words: '', role: '', department: '' });
  const [open, setOpen] = useState(null);
  const load = useLoad(() => readPeople(manage, access?.workspace?.owner_id));
  const again = () => load.reload(true);
  return (
    <Load load={load} isEmpty={(d) => !d.people.length} empty={<StateCard icon="team" title={t('noPeople')} text={t('noPeopleText')} />}>
      {(d) => {
        const rows = d.people.filter(
          (p) =>
            `${p.name} ${p.username}`.toLowerCase().includes(f.words.toLowerCase()) &&
            (!f.role || String(p.role_id) === f.role) &&
            (!f.department || p.departments.some((x) => String(x.id) === f.department)),
        );
        const waiting = d.people.filter((p) => p.account?.reset_requested_at || isPaused(p.account) || (p.account && !p.account.is_active));
        return (
          <>
            <Stats>
              <Stat icon="team" label={t('people')} value={d.people.length} />
              <Stat icon="projects" label={t('departments')} value={d.departments.length} to="/team/departments" />
              <Stat icon="tasks" label={t('withOpenTasks')} value={d.people.filter((p) => p.tasks.some(isOpen)).length} />
              <Stat icon="warn" label={t('needsAttention')} value={waiting.length} tone={waiting.length ? 'warning' : ''} />
            </Stats>
            <div className="flex flex-wrap items-center gap-3">
              <Input
                type="search"
                hideLabel
                label={t('searchPeople')}
                placeholder={t('searchPeople')}
                value={f.words}
                onChange={(e) => setF({ ...f, words: e.target.value })}
                dir="auto"
                className="min-w-52 flex-1 max-sm:basis-full"
                inputClass="rounded-full! px-4!"
              />
              {d.roles.length > 0 && (
                <Select
                  pill
                  icon="settings"
                  label={t('role')}
                  value={f.role}
                  onChange={(e) => setF({ ...f, role: e.target.value })}
                  options={[['', t('allRoles')], ...d.roles.map((r) => [String(r.id), r.name, { dot: r.color }])]}
                  className="w-40 max-sm:flex-1"
                />
              )}
              {d.departments.length > 0 && (
                <Select
                  pill
                  icon="projects"
                  label={t('department')}
                  value={f.department}
                  onChange={(e) => setF({ ...f, department: e.target.value })}
                  options={[['', t('allDepartments')], ...d.departments.map((x) => [String(x.id), x.name, { dot: x.color }])]}
                  className="w-40 max-sm:flex-1"
                />
              )}
              {manage && (
                <Button kind="main" icon="plus" onClick={() => setOpen('add')}>
                  {t('addPerson')}
                </Button>
              )}
            </div>
            {rows.length ? (
              <ul className="grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(264px,1fr))]">
                {rows.map((p) => (
                  <PersonCard key={p.id} person={p} me={p.id === user.id} admin={d.admin} onOpen={manage && (() => setOpen(p))} />
                ))}
              </ul>
            ) : (
              <StateCard icon="ask" title={t('noMatches')} text={t('noMatchesText')} />
            )}
            {open === 'add' && (
              <AddPerson
                roles={d.roles}
                departments={d.departments}
                onClose={() => {
                  setOpen(null);
                  again();
                }}
              />
            )}
            {open && open !== 'add' && (
              <Person
                key={open.id}
                person={d.people.find((p) => p.id === open.id) ?? open}
                roles={d.roles}
                departments={d.departments}
                onClose={() => setOpen(null)}
                onChange={again}
              />
            )}
          </>
        );
      }}
    </Load>
  );
}

function PersonCard({ person: p, me, admin, onOpen }) {
  const { t, date, count } = usePrefs();
  const u = p.account;
  const open = p.tasks.filter(isOpen);
  const name = (
    <>
      <bdi>{p.name}</bdi>
      {me && ` (${t('you')})`}
    </>
  );
  return (
    <Card as="li" className="relative flex flex-col overflow-clip p-0!">
      <div className="tint h-16" style={{ '--tint': p.role_color || undefined }}>
        <svg aria-hidden="true" viewBox="0 0 260 64" preserveAspectRatio="xMidYMid slice" className="size-full opacity-25" fill="#fff">
          <path d="M150 60C190 58 226 44 252 14C220 30 186 40 150 42ZM118 66C160 66 200 50 224 26C190 44 156 50 118 50Z" />
        </svg>
      </div>
      <div className="flex flex-1 flex-col gap-3 px-4 pb-4">
        <div className="-mt-8 flex items-end justify-between gap-2">
          <span className="relative rounded-full ring-4 ring-card">
            <Avatar name={p.name} size={60} className="bg-selected text-xl" />
            {u && (
              <span
                title={t(!u.is_active ? 'stopped' : isPaused(u) ? 'paused' : 'active')}
                className="absolute end-0.5 bottom-0.5 size-3.5 rounded-full border-2 border-card"
                style={{ background: !u.is_active ? 'var(--s-late)' : isPaused(u) ? 'var(--s-nobody)' : 'var(--s-ready)' }}
              />
            )}
          </span>
          {p.role_name && (
            <Tag>
              <bdi>{p.role_name}</bdi>
            </Tag>
          )}
        </div>
        <div>
          {onOpen ? (
            <button
              type="button"
              onClick={onOpen}
              className="cursor-pointer text-start font-display text-lg/7 font-semibold after:absolute after:inset-0 after:rounded-lg hover:underline"
            >
              {name}
            </button>
          ) : (
            <b className="block font-display text-lg/7">{name}</b>
          )}
          <p dir="ltr" className="text-sm/5 text-muted rtl:text-right">
            @{p.username}
          </p>
        </div>
        {(p.departments.length > 0 || p.is_owner || u?.reset_requested_at || isPaused(u) || (u && !u.is_active)) && (
          <div className="flex flex-wrap gap-1.5">
            {p.is_owner && <Tag kind="success">{t('ownerTag')}</Tag>}
            {p.departments.map((x) => (
              <span key={x.id} className="rounded-full border border-line px-2.5 py-0.5 text-sm/5">
                <bdi>{x.name}</bdi>
                {x.is_head && ` (${t('head')})`}
              </span>
            ))}
            {u?.reset_requested_at && (
              <Tag kind="warning" icon="warn">
                {t('wantsPassword')}
              </Tag>
            )}
            {u && !u.is_active && <Tag kind="danger">{t('stopped')}</Tag>}
            {isPaused(u) && <Tag kind="warning">{t('pausedUntil', { date: date(u.hold_until) })}</Tag>}
          </div>
        )}
        <div className="mt-auto flex flex-col gap-1.5 border-t border-line pt-3">
          <HealthBar health={health(open)} />
          <span className="flex flex-wrap justify-between gap-x-2 text-sm/5 text-muted">
            <span>{count('openTask', open.length)}</span>
            {admin && <span>{u?.last_login_at ? t('lastSeen', { date: date(u.last_login_at) }) : t('neverSeen')}</span>}
          </span>
        </div>
      </div>
    </Card>
  );
}
