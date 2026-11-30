import React, { useState } from 'react';
import { KeyRound, Loader2, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react';
import { useCreateUser, useDeleteUser, useResetPassword, useUpdateUser, useUsers } from '../../hooks/useApi';
import InviteModal from '../../components/users/InviteModal';
import OdooUserPicker from '../../components/users/OdooUserPicker';
import { useOdooSettings } from '../../hooks/useApi';
import { CreatedUser, Role, User } from '../../types';
import { useI18n } from '../../i18n';

interface UsersPageProps {
  me: User;
  addToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

const roleLabel: Record<Role, string> = {
  admin: 'Admin',
  manager: 'Manager',
  member: 'Member',
};

export default function UsersPage({ me, addToast }: UsersPageProps) {
  const { t } = useI18n();
  const users = useUsers(true);
  const createUser = useCreateUser();
  const updateUser = useUpdateUser();
  const deleteUser = useDeleteUser();
  const resetPassword = useResetPassword();
  const [invite, setInvite] = useState<{ user: CreatedUser; reset: boolean } | null>(null);

  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('member');
  const [odooUser, setOdooUser] = useState<{ id: number | null; name: string }>({ id: null, name: '' });
  const odooSettings = useOdooSettings(true);
  const odooReady = !!odooSettings.data?.url && !!odooSettings.data?.db && !!odooSettings.data?.api_key_set;

  const onCreate = (e: React.FormEvent) => {
    e.preventDefault();
    createUser.mutate({ username: username.trim(), display_name: displayName.trim(), password: password || undefined, role,
      odoo_user_id: odooUser.id, odoo_user_name: odooUser.name }, {
      onSuccess: (created) => {
        setUsername(''); setDisplayName(''); setPassword(''); setRole('member'); setOdooUser({ id: null, name: '' });
        setInvite({ user: created as CreatedUser, reset: false });
      },
      onError: (err) => addToast('error', t('Could not add user'), (err as Error).message),
    });
  };

  const inputCls = 'input';
  const selectCls =
    'rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200';

  return (
    <div className="max-w-4xl">
      <header className="mb-6">
        <h1 className="flex items-center gap-2 text-xl font-semibold text-neutral-900 dark:text-neutral-100">
          <Users className="h-5 w-5 text-indigo-600 dark:text-indigo-400" /> {t('Users')}
        </h1>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          {t('Members view and transcribe meetings. Managers can also assign tasks to Odoo. Admins also manage users and settings.')}
        </p>
      </header>

      <form onSubmit={onCreate} className="card mb-6 p-5">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
          <UserPlus className="h-4 w-4" /> {t('New user')}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input dir="ltr" value={username} onChange={(e) => setUsername(e.target.value)} placeholder={t('Username')} className={inputCls} />
          <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder={t('Display name (optional)')} className={inputCls} />
          <input dir="ltr" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('Temporary password (empty = generate one)')} className={inputCls} />
          <select value={role} onChange={(e) => setRole(e.target.value as Role)} className="input">
            <option value="member">{t('Member')}</option>
            <option value="manager">{t('Manager')}</option>
            <option value="admin">{t('Admin')}</option>
          </select>
          {odooReady && (
            <div className="sm:col-span-2">
              <label className="label">{t('Same person in Odoo (optional)')}</label>
              <OdooUserPicker value={odooUser.id} onChange={(id, name) => setOdooUser({ id, name })} />
            </div>
          )}
        </div>
        <button type="submit" disabled={createUser.isPending || username.trim().length < 3 || (password.length > 0 && password.length < 6)} className="btn-primary mt-3">
          {createUser.isPending && <Loader2 className="h-4 w-4 animate-spin" />} {t('Add user')}
        </button>
        <p className="mt-2 text-xs text-neutral-400">{t('The user signs in with a temporary password and must choose their own the first time.')}</p>
      </form>

      <section className="card divide-y divide-neutral-100 dark:divide-neutral-800">
        {(users.data || []).map((u) => (
          <div key={u.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
              {(u.display_name || u.username).slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
                {u.display_name} <span dir="ltr" className="text-xs text-neutral-400">@{u.username}</span>
              </p>
              <p className="mt-0.5 flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                <ShieldCheck className="h-3.5 w-3.5" /> {t(roleLabel[u.role] || u.role)}
                {u.odoo_user_id ? (
                  <span className="rounded bg-violet-50 px-1.5 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">Odoo: {u.odoo_user_name || `#${u.odoo_user_id}`}</span>
                ) : null}
                {u.must_change_password && (
                  <span className="rounded bg-amber-100 px-1.5 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">{t('Invited, not signed in yet')}</span>
                )}
                {!u.is_active && (
                  <span className="rounded bg-red-100 px-1.5 text-red-700 dark:bg-red-500/15 dark:text-red-300">{t('Disabled')}</span>
                )}
              </p>
            </div>
            {u.id !== me.id && (
              <div className="flex flex-wrap items-center gap-2">
                {odooReady && (
                  <OdooUserPicker
                    compact
                    value={u.odoo_user_id ?? null}
                    onChange={(id, name) => updateUser.mutate(
                      { id: u.id, body: id ? { odoo_user_id: id, odoo_user_name: name } : { clear_odoo_user: true } },
                      { onError: (err) => addToast('error', t('Update failed'), (err as Error).message) },
                    )}
                  />
                )}
                <select
                  value={u.role}
                  onChange={(e) => updateUser.mutate({ id: u.id, body: { role: e.target.value as Role } }, {
                    onError: (err) => addToast('error', t('Update failed'), (err as Error).message),
                  })}
                  className={selectCls}
                >
                  <option value="member">{t('Member')}</option>
                  <option value="manager">{t('Manager')}</option>
                  <option value="admin">{t('Admin')}</option>
                </select>
                <button
                  onClick={() => updateUser.mutate({ id: u.id, body: { is_active: !u.is_active } }, {
                    onError: (err) => addToast('error', t('Update failed'), (err as Error).message),
                  })}
                  className="btn-secondary !px-2.5 !py-1.5 text-xs"
                >
                  {u.is_active ? t('Disable') : t('Enable')}
                </button>
                <button
                  onClick={() => {
                    if (!confirm(t('Give {name} a new temporary password? The current password stops working.', { name: u.display_name }))) return;
                    resetPassword.mutate(u.id, {
                      onSuccess: (created) => setInvite({ user: created, reset: true }),
                      onError: (err) => addToast('error', t('Update failed'), (err as Error).message),
                    });
                  }}
                  title={t('Reset password')}
                  className="btn-secondary !px-2.5 !py-1.5 text-xs"
                >
                  <KeyRound className="h-3.5 w-3.5" /> {t('Reset password')}
                </button>
                <button
                  onClick={() => {
                    if (confirm(t('Delete {name} permanently?', { name: u.display_name }))) {
                      deleteUser.mutate(u.id, { onError: (err) => addToast('error', t('Delete failed'), (err as Error).message) });
                    }
                  }}
                  className="icon-btn hover:text-red-600 dark:hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        ))}
      </section>

      {invite && <InviteModal user={invite.user} reset={invite.reset} onClose={() => setInvite(null)} />}
    </div>
  );
}
