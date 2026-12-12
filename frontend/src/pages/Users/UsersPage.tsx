import PageArtwork from '../../components/ui/PageArtwork';
import React, { useMemo, useState } from 'react';
import {
  Ban, BellRing, History, KeyRound, Loader2, MailPlus, MoreHorizontal, PauseCircle, PlayCircle, Search, ShieldCheck, Trash2,
  UserCheck, UserPlus, Users,
} from 'lucide-react';
import {
  useCreateUser, useDeleteUser, useOdooSettings, useResetPassword, useSetUserStatus, useUpdateUser, useUsers,
} from '../../hooks/useApi';
import InviteModal from '../../components/users/InviteModal';
import OdooUserPicker from '../../components/users/OdooUserPicker';
import PasswordModal from '../../components/users/PasswordModal';
import StatusModal from '../../components/users/StatusModal';
import UserDrawer from '../../components/users/UserDrawer';
import Modal from '../../components/ui/Modal';
import { CreatedUser, Role, User } from '../../types';
import { useI18n } from '../../i18n';
import Select from '../../components/ui/Select';

interface UsersPageProps {
  me: User;
  addToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
  /** Team page tabs, shown under the banner. */
  tabs?: React.ReactNode;
  /** Workspace role and departments per person, shown as columns of the same table. */
  access?: PeopleAccess;
}

export interface PeopleAccess {
  roleOptions: { value: string; label: string }[];
  roleOf: (userId: number) => string;
  role: (userId: number) => React.ReactNode;
  departments: (userId: number) => React.ReactNode;
}

const roleLabel: Record<Role, string> = { admin: 'Admin', manager: 'Manager', member: 'Member' };
const roleStyle: Record<Role, string> = {
  admin: 'bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300',
  manager: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300',
  member: 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300',
};

function NewUserModal({ odooReady, onClose, onCreated, addToast }: {
  odooReady: boolean; onClose: () => void; onCreated: (u: CreatedUser) => void; addToast: UsersPageProps['addToast'];
}) {
  const { t } = useI18n();
  const createUser = useCreateUser();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('member');
  const [odooUser, setOdooUser] = useState<{ id: number | null; name: string }>({ id: null, name: '' });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    createUser.mutate({
      username: username.trim(), display_name: displayName.trim(), password: password || undefined, role,
      odoo_user_id: odooUser.id, odoo_user_name: odooUser.name,
    }, {
      onSuccess: (created) => onCreated(created as CreatedUser),
      onError: (err) => addToast('error', t('Could not add user'), (err as Error).message),
    });
  };

  return (
    <Modal title={t('Invite user')} onClose={onClose}>
      {/* autoComplete off + unusual names keep the browser from filling in the admin's own login */}
      <form onSubmit={submit} autoComplete="off" className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">{t('Username')}</label>
            <input name="invite-username" autoComplete="off" dir="ltr" autoFocus value={username}
              onChange={(e) => setUsername(e.target.value)} placeholder="sara" className="input" />
          </div>
          <div>
            <label className="label">{t('Display name (optional)')}</label>
            <input name="invite-display" autoComplete="off" dir="auto" value={displayName}
              onChange={(e) => setDisplayName(e.target.value)} placeholder={t('e.g. Sara Ahmed')} className="input" />
          </div>
        </div>
        <div>
          <label className="label">{t('Role')}</label>
          <div className="grid grid-cols-3 gap-2">
            {(['member', 'manager', 'admin'] as Role[]).map((r) => (
              <button type="button" key={r} onClick={() => setRole(r)}
                className={`rounded-lg border px-3 py-2 text-start text-xs ${role === r
                  ? 'border-blue-500 bg-blue-50 text-blue-800 dark:bg-blue-500/10 dark:text-blue-200'
                  : 'border-neutral-200 hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800'}`}>
                <span className="block text-sm font-semibold">{t(roleLabel[r])}</span>
                <span className="text-neutral-500">{t({ member: 'Own meetings', manager: 'All meetings + Odoo', admin: 'Everything' }[r])}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="label">{t('Temporary password (empty = generate one)')}</label>
          <input name="invite-temp-password" type="password" autoComplete="new-password" dir="ltr" value={password}
            onChange={(e) => setPassword(e.target.value)} className="input" />
        </div>
        {odooReady && (
          <div>
            <label className="label">{t('Same person in Odoo (optional)')}</label>
            <OdooUserPicker value={odooUser.id} onChange={(id, name) => setOdooUser({ id, name })} />
          </div>
        )}
        <p className="text-xs text-neutral-400">{t('The user signs in with a temporary password and must choose their own the first time.')}</p>
        <button type="submit" disabled={createUser.isPending || username.trim().length < 3 || (password.length > 0 && password.length < 6)}
          className="btn-primary w-full">
          {createUser.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <MailPlus className="h-4 w-4" />} {t('Create and get the invite')}
        </button>
      </form>
    </Modal>
  );
}

const isOnHold = (u: User) => !!u.hold_until && new Date(u.hold_until + 'Z') > new Date();

export default function UsersPage({ me, addToast, tabs, access }: UsersPageProps) {
  const { t, locale } = useI18n();
  const users = useUsers(true);
  const updateUser = useUpdateUser();
  const deleteUser = useDeleteUser();
  const resetPassword = useResetPassword();
  const odooSettings = useOdooSettings(true);
  const odooReady = !!odooSettings.data?.url && !!odooSettings.data?.db && !!odooSettings.data?.api_key_set;

  const [newOpen, setNewOpen] = useState(false);
  const [invite, setInvite] = useState<{ user: CreatedUser; reset: boolean } | null>(null);
  const [passwordFor, setPasswordFor] = useState<User | null>(null);
  const [statusFor, setStatusFor] = useState<{ user: User; action: 'hold' | 'block' } | null>(null);
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [viewing, setViewing] = useState<User | null>(null);
  const setStatus = useSetUserStatus();
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  const all = users.data || [];
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((u) => (!roleFilter || (access ? access.roleOf(u.id) === roleFilter : u.role === roleFilter))
      && (!q || u.username.toLowerCase().includes(q) || u.display_name.toLowerCase().includes(q)));
  }, [all, query, roleFilter, access]);

  const onError = (err: unknown) => addToast('error', t('Update failed'), (err as Error).message);

  const statusChip = (u: User) => {
    if (!u.is_active) {
      return <span title={u.status_reason || ''} className="chip bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300"><Ban className="h-3 w-3" /> {t('Blocked')}</span>;
    }
    if (isOnHold(u)) {
      return (
        <span title={u.status_reason || ''} className="chip bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">
          <PauseCircle className="h-3 w-3" /> {t('On hold until {date}', { date: new Date(u.hold_until + 'Z').toLocaleDateString(locale, { dateStyle: 'medium' }) })}
        </span>
      );
    }
    if (u.reset_requested_at) return <span className="chip bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"><BellRing className="h-3 w-3" /> {t('Asked for a new password')}</span>;
    if (u.must_change_password) return <span className="chip bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"><MailPlus className="h-3 w-3" /> {t('Invited, not signed in yet')}</span>;
    return <span className="chip bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"><UserCheck className="h-3 w-3" /> {t('Active')}</span>;
  };

  const activate = (u: User) => setStatus.mutate({ id: u.id, action: 'activate' }, {
    onSuccess: () => addToast('success', t('{name} can sign in again', { name: u.display_name })), onError,
  });
  const remove = (u: User) => {
    if (!confirm(t('Remove {name}? Their meetings are kept and move to you.', { name: u.display_name }))) return;
    deleteUser.mutate(u.id, {
      onSuccess: () => { setViewing(null); addToast('info', t('User removed'), u.display_name); },
      onError: (err) => addToast('error', t('Delete failed'), (err as Error).message),
    });
  };

  /** Hold / block / reactivate / remove, used by the row menu and the user panel. */
  const userActions = (u: User) => {
    const list: { label: string; icon: React.ReactNode; run: () => void; danger?: boolean }[] = [];
    if (!u.is_active || isOnHold(u)) {
      list.push({ label: t('Reactivate'), icon: <PlayCircle className="h-4 w-4" />, run: () => activate(u) });
    }
    if (u.is_active && !isOnHold(u)) {
      list.push({ label: t('Put on hold'), icon: <PauseCircle className="h-4 w-4" />, run: () => setStatusFor({ user: u, action: 'hold' }) });
    }
    if (u.is_active) {
      list.push({ label: t('Block account'), icon: <Ban className="h-4 w-4" />, run: () => setStatusFor({ user: u, action: 'block' }) });
    }
    list.push({ label: t('Remove user'), icon: <Trash2 className="h-4 w-4" />, run: () => remove(u), danger: true });
    return list;
  };
  const stats = [
    { label: t('All users'), value: all.length },
    { label: t('Admins and managers'), value: all.filter((u) => u.role !== 'member').length },
    { label: t('Waiting for first sign-in'), value: all.filter((u) => u.must_change_password).length },
    { label: t('Blocked or on hold'), value: all.filter((u) => !u.is_active || isOnHold(u)).length },
  ];

  return (
    <div>
      <header className="page-heading">
        <PageArtwork variant="team" />
        <div>
          <h1 className="page-title">{t('Team')}</h1>
          <p className="page-description">
            {t('People, roles and departments in this workspace. What each person can do comes from their role.')}
          </p>
        </div>
        <button onClick={() => setNewOpen(true)} className="btn-primary"><UserPlus className="h-4 w-4" /> {t('Invite user')}</button>
      </header>
      {tabs}

      {all.some((u) => u.reset_requested_at) && (
        <section className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
            <BellRing className="h-4 w-4" /> {t('Asked for a new password')}
          </h2>
          <ul className="space-y-1.5">
            {all.filter((u) => u.reset_requested_at).map((u) => (
              <li key={u.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{u.display_name}</span>
                <span dir="ltr" className="text-xs text-amber-800/70 dark:text-amber-200/70">@{u.username}</span>
                <span className="text-xs text-amber-800/70 dark:text-amber-200/70">
                  {new Date(u.reset_requested_at + 'Z').toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}
                </span>
                <button
                  onClick={() => resetPassword.mutate(u.id, { onSuccess: (created) => setInvite({ user: created, reset: true }), onError })}
                  disabled={resetPassword.isPending}
                  className="btn-primary ms-auto !py-1 text-xs"
                >
                  <KeyRound className="h-3.5 w-3.5" /> {t('Send a temporary password')}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mb-5 grid gap-3 grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card min-w-0 px-[18px] py-[15px]">
            <span>
              <span className="block text-xs text-neutral-500">{s.label}</span>
              <span className="text-[26px] font-bold tabular-nums">{s.value}</span>
            </span>
          </div>
        ))}
      </section>

      <div className="card !rounded-2xl shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b border-neutral-100 p-3 dark:border-neutral-800">
          <div className="relative min-w-0 basis-full sm:flex-1">
            <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-neutral-400" />
            <input name="user-search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder={t('Search users')} className="input !ps-9" />
          </div>
          <Select value={roleFilter} onChange={(v) => setRoleFilter(v)} ariaLabel={t('Filter by role')} options={[
            { value: '', label: t('All roles') },
            ...(access ? access.roleOptions : (['admin', 'manager', 'member'] as Role[]).map((r) => ({ value: r, label: t(roleLabel[r]) }))),
          ]} />
        </div>

        <div className="overflow-x-auto lg:overflow-visible">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50/70 text-xs text-neutral-500 dark:bg-neutral-800/40">
              <tr>
                <th className="px-4 py-2.5 text-start font-medium">{t('User')}</th>
                <th className="px-4 py-2.5 text-start font-medium">{t('Role')}</th>
                {access && <th className="px-4 py-2.5 text-start font-medium">{t('Departments')}</th>}
                {odooReady && <th className="px-4 py-2.5 text-start font-medium">Odoo</th>}
                <th className="px-4 py-2.5 text-start font-medium">{t('Status')}</th>
                <th className="px-4 py-2.5 text-end font-medium">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {users.isLoading && (
                <tr><td colSpan={7} className="py-10 text-center text-neutral-400"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></td></tr>
              )}
              {shown.map((u) => {
                const isMe = u.id === me.id;
                return (
                  <tr key={u.id} className={`hover:bg-neutral-50/60 dark:hover:bg-neutral-800/30 ${!u.is_active || isOnHold(u) ? 'opacity-70' : ''}`}>
                    <td className="px-4 py-3">
                      <button onClick={() => setViewing(u)} title={t('Open history')} className="flex items-center gap-3 text-start">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--workspace-tint)] text-xs font-bold text-[var(--workspace-link)]">
                          {(u.display_name || u.username).trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-neutral-900 dark:text-neutral-100">
                            {u.display_name} {isMe && <span className="text-xs font-normal text-neutral-400">({t('you')})</span>}
                          </p>
                          <p dir="ltr" className="text-start text-xs text-neutral-400">@{u.username} · {new Date(u.created_at + 'Z').toLocaleDateString(locale)}</p>
                        </div>
                      </button>
                    </td>
                    {access ? (
                      <>
                        <td className="px-4 py-3">{access.role(u.id)}</td>
                        <td className="min-w-[240px] px-4 py-3">{access.departments(u.id)}</td>
                      </>
                    ) : <td className="px-4 py-3">
                      {isMe ? (
                        <span className={`chip ${roleStyle[u.role]}`}><ShieldCheck className="h-3 w-3" /> {t(roleLabel[u.role])}</span>
                      ) : (
                        <Select value={u.role} onChange={(v) => updateUser.mutate({ id: u.id, body: { role: v as Role } }, { onError })}
                          triggerClassName={`chip !px-3 !py-1 font-semibold ${roleStyle[u.role]}`}
                          options={(['member', 'manager', 'admin'] as Role[]).map((r) => ({ value: r, label: t(roleLabel[r]) }))} />
                      )}
                    </td>}
                    {odooReady && (
                      <td className="px-4 py-3">
                        <OdooUserPicker compact value={u.odoo_user_id ?? null}
                          onChange={(id, name) => updateUser.mutate(
                            { id: u.id, body: id ? { odoo_user_id: id, odoo_user_name: name } : { clear_odoo_user: true } }, { onError })} />
                      </td>
                    )}
                    <td className="px-4 py-3">{statusChip(u)}</td>
                    <td className="px-4 py-3">
                      <div className="relative flex justify-end gap-1">
                        <button onClick={() => setViewing(u)} title={t('Open history')} className="icon-btn"><History className="h-4 w-4" /></button>
                        <button onClick={() => setPasswordFor(u)} title={isMe ? t('Change my password') : t('Password')} className="icon-btn">
                          <KeyRound className="h-4 w-4" />
                        </button>
                        {!isMe && (
                          <button onClick={() => setMenuFor(menuFor === u.id ? null : u.id)} title={t('More actions')} className="icon-btn">
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        )}
                        {menuFor === u.id && (
                          <>
                            <div className="fixed inset-0 z-10" onClick={() => setMenuFor(null)} />
                            <div className="absolute end-0 top-9 z-20 w-56 overflow-hidden rounded-xl border border-neutral-200 bg-white py-1 text-start text-sm shadow-xl dark:border-neutral-700 dark:bg-neutral-900">
                              {userActions(u).map((a) => (
                                <button key={a.label} onClick={() => { setMenuFor(null); a.run(); }}
                                  className={`flex w-full items-center gap-2 px-3 py-2 text-start hover:bg-neutral-50 dark:hover:bg-neutral-800 ${a.danger ? 'text-red-600 dark:text-red-400' : ''}`}>
                                  {a.icon} {a.label}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!users.isLoading && shown.length === 0 && (
                <tr><td colSpan={7} className="py-10 text-center text-sm text-neutral-400">{t('No users match.')}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {newOpen && (
        <NewUserModal odooReady={odooReady} addToast={addToast} onClose={() => setNewOpen(false)}
          onCreated={(created) => { setNewOpen(false); setInvite({ user: created, reset: false }); }} />
      )}
      {invite && <InviteModal user={invite.user} reset={invite.reset} onClose={() => setInvite(null)} />}
      {statusFor && (
        <StatusModal user={statusFor.user} action={statusFor.action} onClose={() => setStatusFor(null)}
          onDone={(m) => addToast('success', m)} onError={(m) => addToast('error', t('Update failed'), m)} />
      )}
      {viewing && (
        <UserDrawer
          user={all.find((u) => u.id === viewing.id) || viewing}
          statusChip={statusChip(all.find((u) => u.id === viewing.id) || viewing)}
          onClose={() => setViewing(null)}
          actions={viewing.id === me.id ? undefined : userActions(all.find((u) => u.id === viewing.id) || viewing).map((a) => (
            <button key={a.label} onClick={a.run} className={`${a.danger ? 'btn-secondary text-red-600 dark:text-red-400' : 'btn-secondary'} !py-1.5 text-xs`}>
              {a.icon} {a.label}
            </button>
          ))}
        />
      )}
      {passwordFor && (
        <PasswordModal
          user={passwordFor}
          isMe={passwordFor.id === me.id}
          onClose={() => setPasswordFor(null)}
          onDone={(message) => addToast('success', message)}
          onTemporary={(created) => setInvite({ user: created, reset: true })}
        />
      )}
    </div>
  );
}
