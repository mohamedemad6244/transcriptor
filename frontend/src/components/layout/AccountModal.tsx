import React, { useEffect, useState } from 'react';
import { Building2, KeyRound, Link2, Loader2, PlugZap, ShieldCheck, Trash2 } from 'lucide-react';
import { useAccess } from '../../services/access';
import { Link } from 'react-router-dom';
import Modal from '../ui/Modal';
import { apiService } from '../../services/api';
import { useI18n } from '../../i18n';
import { User } from '../../types';

interface AccountModalProps {
  user: User;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/** "My account": who I am, and change my password. Available to every user. */
export default function AccountModal({ user: initialUser, onClose, onSaved }: AccountModalProps) {
  const { t } = useI18n();
  const [user, setUser] = useState(initialUser);
  const { me, can } = useAccess();
  const ws = me?.workspace;
  // the copy held by the app can be older than a key saved earlier in this session
  useEffect(() => { apiService.me().then(setUser).catch(() => {}); }, []);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (next.length < 6) return setError(t('The new password needs at least 6 characters.'));
    if (next !== repeat) return setError(t('The two new passwords are not the same.'));
    setBusy(true);
    try {
      await apiService.changePassword(current, next);
      onSaved(t('Password changed'));
      onClose();
    } catch (err: any) {
      setError(err?.message || t('Something went wrong'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t('My account')} onClose={onClose} width="max-w-md">
      <div className="mb-5 flex items-center gap-3 rounded-xl bg-neutral-50 p-3 dark:bg-neutral-800/50">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-600 text-base font-semibold text-white">
          {(user.display_name || user.username).slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{user.display_name}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-neutral-500">
            <span dir="ltr">@{user.username}</span>
            <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3 w-3" /> {me?.role.name || t({ admin: 'Admin', manager: 'Manager', member: 'Member' }[user.role] || user.role)}</span>
            {user.odoo_user_id ? <span className="inline-flex items-center gap-1"><Link2 className="h-3 w-3" /> Odoo: {user.odoo_user_name}</span> : null}
          </p>
        </div>
      </div>
      {ws && (
        <div className="-mt-3 mb-5 flex items-center gap-3 rounded-xl border border-neutral-200 px-3 py-2.5 text-sm dark:border-neutral-700">
          <Building2 className="h-4 w-4 shrink-0 text-blue-600" />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-neutral-500">{t('Workspace')}</p>
            <p className="truncate font-medium">{ws.name}</p>
          </div>
          <div className="text-end">
            <p className="text-xs text-neutral-500">{t('Workspace ID')}</p>
            <code dir="ltr" className="rounded bg-neutral-100 px-1.5 py-0.5 text-sm font-semibold dark:bg-neutral-800">{ws.code}</code>
          </div>
        </div>
      )}
      {ws && (
        <p className="-mt-3 mb-5 flex flex-wrap items-center gap-x-2 px-1 text-xs text-neutral-500">
          <span>{t('Owner')}: <strong className="text-neutral-700 dark:text-neutral-200">{ws.owner?.name ?? '—'}</strong>
            {ws.owner?.id === user.id && <> ({t('you')})</>}</span>
          {can('workspace.settings') && (
            <Link to="/settings?section=workspace" onClick={onClose} className="ms-auto font-medium text-blue-600 hover:underline dark:text-blue-400">
              {t('Manage workspace')}
            </Link>
          )}
        </p>
      )}

      <form onSubmit={submit} className="space-y-3" autoComplete="off">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><KeyRound className="h-4 w-4 text-blue-600" /> {t('Change password')}</h3>
        <div>
          <label className="label">{t('Current password')}</label>
          <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" className="input" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">{t('New password')}</label>
            <input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" className="input" />
          </div>
          <div>
            <label className="label">{t('Repeat the new password')}</label>
            <input type="password" value={repeat} onChange={(e) => setRepeat(e.target.value)} autoComplete="new-password" className="input" />
          </div>
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
        <button type="submit" disabled={busy || !current || !next} className="btn-primary w-full">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} {t('Change password')}
        </button>
      </form>

      <OdooKeySection user={user} onChange={(u, message) => { setUser(u); onSaved(message); }} />
    </Modal>
  );
}

/** Optional personal Odoo key: tasks and messages I send then come from my own Odoo account. */
function OdooKeySection({ user, onChange }: { user: User; onChange: (user: User, message: string) => void }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [login, setLogin] = useState(user.odoo_login || '');
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const updated = await apiService.saveMyOdooKey(login.trim(), key.trim());
      setKey('');
      setEditing(false);
      onChange(updated, t('Odoo key saved'));
    } catch (err: any) {
      setError(err?.message || t('Something went wrong'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      onChange(await apiService.removeMyOdooKey(), t('Odoo key removed'));
    } catch (err: any) {
      setError(err?.message || t('Something went wrong'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-6 border-t border-neutral-200 pt-5 dark:border-neutral-800">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><PlugZap className="h-4 w-4 text-blue-600" /> {t('My Odoo key (optional)')}</h3>
      <p className="mt-1 text-xs leading-5 text-neutral-500">
        {t('With your own key, tasks and messages you send to Odoo come from your Odoo account and follow your Odoo rights. Without one, the company connection is used.')}
      </p>

      {user.odoo_key_set && !editing ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm dark:border-emerald-500/30 dark:bg-emerald-500/10">
          <span className="flex-1 text-emerald-800 dark:text-emerald-200">
            {t('Connected as')} <b dir="ltr">{user.odoo_login}</b>
          </span>
          <button type="button" onClick={() => setEditing(true)} className="btn-secondary px-3 py-1.5 text-xs">{t('Change')}</button>
          <button type="button" onClick={remove} disabled={busy} className="btn-secondary px-3 py-1.5 text-xs text-red-600">
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />} {t('Remove')}
          </button>
        </div>
      ) : (
        <form onSubmit={save} className="mt-3 space-y-3" autoComplete="off">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">{t('Odoo login')}</label>
              <input value={login} onChange={(e) => setLogin(e.target.value)} placeholder="name@company.com" dir="ltr" className="input" />
            </div>
            <div>
              <label className="label">{t('Odoo API key')}</label>
              <input type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="new-password" dir="ltr" className="input" />
            </div>
          </div>
          <p className="text-xs text-neutral-500">{t('In Odoo: your avatar, then My Profile (Preferences), Account Security, New API Key.')}</p>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={busy || !login.trim() || !key.trim()} className="btn-primary flex-1">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlugZap className="h-4 w-4" />} {t('Check and save')}
            </button>
            {user.odoo_key_set && <button type="button" onClick={() => { setEditing(false); setError(''); }} className="btn-secondary">{t('Cancel')}</button>}
          </div>
        </form>
      )}
    </section>
  );
}
