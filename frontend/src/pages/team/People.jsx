import { useState } from 'react';
import { api } from '../../api/index.js';
import { orElse, useLoad } from '../../app/hooks.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useSession } from '../../app/session.jsx';
import { Avatar, Button, Input, Load, Meta, StateCard, Tag } from '../../ui/index.jsx';
import AddPerson from './AddPerson.jsx';
import Person from './Person.jsx';

export const isPaused = (u) => !!u?.hold_until && new Date(u.hold_until) > new Date();

export default function People() {
  const { t, date, count } = usePrefs();
  const { user, can, access } = useSession();
  const manage = can('managePeople');
  const [words, setWords] = useState('');
  const [open, setOpen] = useState(null);
  // Members carry the role and departments. Accounts carry status and last sign in, and need team.manage to read.
  const load = useLoad(async () => {
    const [members, users, roles, departments] = await Promise.all([
      api.members(),
      manage ? orElse(api.users(), []) : [], // GET /auth/users needs team.manage
      orElse(api.roles(), []),
      orElse(api.departments(), []),
    ]);
    const people = members.map((m) => ({
      ...m,
      is_owner: m.id === access.workspace.owner_id, // GET /members does not mark the owner
      account: users.find((u) => u.id === m.id) ?? null,
      role_name: m.role_name || roles.find((r) => r.id === m.role_id)?.name || '',
    }));
    return { people, roles, departments, admin: users.length > 0 };
  });
  const again = () => load.reload(true);
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <Input
          type="search"
          label={t('searchPeople')}
          value={words}
          onChange={(e) => setWords(e.target.value)}
          dir="auto"
          className="w-full sm:w-80"
        />
        {manage && (
          <Button kind="main" icon="plus" disabled={!load.data} onClick={() => setOpen('add')}>
            {t('addPerson')}
          </Button>
        )}
      </div>
      <Load load={load} isEmpty={(d) => !d.people.length} empty={<StateCard icon="team" title={t('noPeople')} text={t('noPeopleText')} />}>
        {(d) => {
          const rows = d.people.filter((p) => `${p.name} ${p.username}`.toLowerCase().includes(words.toLowerCase()));
          return (
            <>
              <span className="text-sm text-muted">{count('person', rows.length)}</span>
              <ul className="rounded-lg border border-line bg-card px-4 sm:px-6">
                {rows.map((p) => (
                  <li key={p.id} className="relative flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line py-3 first:border-0">
                    <Avatar name={p.name} size={40} />
                    <div className="min-w-0 flex-1 basis-52">
                      {manage ? (
                        <button
                          type="button"
                          onClick={() => setOpen(p)}
                          className="cursor-pointer text-start font-semibold after:absolute after:inset-0 hover:underline"
                        >
                          <bdi>{p.name}</bdi>
                          {p.id === user.id && ` (${t('you')})`}
                        </button>
                      ) : (
                        <b className="block">
                          <bdi>{p.name}</bdi>
                          {p.id === user.id && ` (${t('you')})`}
                        </b>
                      )}
                      <p className="text-sm/[22px] text-muted" dir="ltr">
                        <span className="block text-start rtl:text-end">@{p.username}</span>
                      </p>
                    </div>
                    <Meta
                      className="basis-40 max-md:order-last max-md:basis-full"
                      parts={p.departments.map(
                        (x) => (x.name || d.departments.find((y) => y.id === x.id)?.name || '') + (x.is_head ? ` (${t('head')})` : ''),
                      )}
                    />
                    <div className="flex flex-wrap gap-2 md:w-64">
                      {p.is_owner && <Tag>{t('ownerTag')}</Tag>}
                      {p.role_name && (
                        <Tag>
                          <bdi>{p.role_name}</bdi>
                        </Tag>
                      )}
                      {p.account?.reset_requested_at && (
                        <Tag kind="warning" icon="warn">
                          {t('wantsPassword')}
                        </Tag>
                      )}
                      {p.account && !p.account.is_active && <Tag kind="danger">{t('stopped')}</Tag>}
                      {isPaused(p.account) && <Tag kind="warning">{t('pausedUntil', { date: date(p.account.hold_until) })}</Tag>}
                    </div>
                    {d.admin && (
                      <span className="w-36 text-sm text-muted max-lg:hidden">
                        {p.account?.last_login_at ? t('lastSeen', { date: date(p.account.last_login_at) }) : t('neverSeen')}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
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
    </>
  );
}
