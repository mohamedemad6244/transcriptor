import React, { useEffect, useState } from 'react';
import { Crown, Loader2 } from 'lucide-react';
import Select from '../../components/ui/Select';
import { useI18n } from '../../i18n';
import type { AddToast } from '../../App';
import { accessApi, useAccess, useMembers } from '../../services/access';

/** Settings → Access: how far manager roles can see. */
export function ManagersAccessForm({ addToast }: { addToast: AddToast }) {
  const { t } = useI18n();
  const { me, refresh, can } = useAccess();
  const [saving, setSaving] = useState(false);
  const value = Boolean(me?.workspace?.managers_see_all);
  const choose = async (all: boolean) => {
    if (all === value) return;
    setSaving(true);
    try {
      await accessApi.updateWorkspace({ managers_see_all: all });
      refresh();
      addToast('success', t('Saved'));
    } catch (e: any) {
      addToast('error', e.message);
    } finally {
      setSaving(false);
    }
  };
  const option = (all: boolean, title: string, hint: string) => (
    <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 ${value === all
      ? 'border-blue-600 bg-blue-50 dark:bg-blue-500/10' : 'border-[var(--workspace-line)]'}`}>
      <input type="radio" name="managers-see" className="mt-1 accent-blue-600" checked={value === all}
        disabled={saving || !can('workspace.settings')} onChange={() => choose(all)} />
      <span><strong className="block text-sm">{title}</strong><span className="text-sm text-[var(--workspace-muted)]">{hint}</span></span>
    </label>
  );
  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold">{t('What managers can see')}</p>
      {option(false, t('Only the departments they head'), t('A Sales head sees Sales meetings and projects.'))}
      {option(true, t('All meetings and projects in this workspace'), t('Every manager sees every department.'))}
      <p className="text-xs text-[var(--workspace-muted)]">
        {t('Admins always see everything. Give one person an exception with "Sees all departments" in Team → People. What other roles see is set per role in Team → Roles.')}
      </p>
    </div>
  );
}

/** Settings → Odoo connection: the workspace's on/off switch. */
export function OdooSwitch({ addToast }: { addToast: AddToast }) {
  const { t } = useI18n();
  const { odooOn, refresh, can } = useAccess();
  const [saving, setSaving] = useState(false);
  const flip = async () => {
    setSaving(true);
    try {
      await accessApi.updateWorkspace({ odoo_enabled: !odooOn });
      refresh();
      addToast('success', !odooOn ? t('Odoo is on for this workspace.') : t('Odoo is off for this workspace.'));
    } catch (e: any) {
      addToast('error', e.message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="mb-5 flex items-start gap-4 rounded-xl border border-[var(--workspace-line)] p-4">
      <div className="flex-1">
        <p className="text-sm font-semibold">{t('Use Odoo in this workspace')}</p>
        <p className="text-sm text-[var(--workspace-muted)]">
          {t('When off, Send to Odoo, Sync and every Odoo field are hidden. Tasks stay in MeetScribe, and the connection below is kept.')}
        </p>
      </div>
      <button type="button" role="switch" aria-checked={odooOn} aria-label={t('Use Odoo in this workspace')}
        disabled={saving || !can('workspace.odoo')} onClick={flip}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${odooOn ? 'bg-blue-600' : 'bg-neutral-300 dark:bg-neutral-600'}`}>
        {saving ? <Loader2 className="absolute inset-0 m-auto h-4 w-4 animate-spin text-white" />
          : <span className={`absolute top-[3px] h-[22px] w-[22px] rounded-full bg-white transition-all ${odooOn ? 'start-[23px]' : 'start-[3px]'}`} />}
      </button>
    </div>
  );
}

/** Settings → Workspace: name, ID and owner. Any Admin can rename it or hand it to someone else. */
export function WorkspaceForm({ addToast }: { addToast: AddToast }) {
  const { t } = useI18n();
  const { me, refresh, can, isAdmin } = useAccess();
  const members = useMembers();
  const ws = me?.workspace;
  const [name, setName] = useState(ws?.name ?? '');
  const [newOwner, setNewOwner] = useState('');
  useEffect(() => { if (ws?.name) setName(ws.name); }, [ws?.name]);
  const [busy, setBusy] = useState(false);
  const editable = can('workspace.settings');
  if (!ws) return null;
  const run = async (job: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await job(); refresh(); addToast('success', done); } catch (e: any) { addToast('error', e.message); } finally { setBusy(false); }
  };
  const others = (members.data || []).filter((m) => m.user_id !== ws.owner?.id && m.is_active);
  const picked = others.find((m) => String(m.user_id) === newOwner);
  return (
    <div className="space-y-5">
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (name.trim() && name.trim() !== ws.name) run(() => accessApi.updateWorkspace({ name: name.trim() }), t('Workspace renamed')); }}>
        <label className="label" htmlFor="ws-name">{t('Workspace name')}</label>
        <div className="flex flex-wrap gap-2">
          <input id="ws-name" dir="auto" className="input min-w-[220px] flex-1" value={name} maxLength={80} disabled={!editable}
            onChange={(e) => setName(e.target.value)} />
          <button className="btn-primary" disabled={!editable || busy || !name.trim() || name.trim() === ws.name}>{t('Save')}</button>
        </div>
      </form>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-[var(--workspace-line)] p-3.5">
          <p className="text-xs text-[var(--workspace-muted)]">{t('Workspace ID')}</p>
          <code dir="ltr" className="text-base font-semibold">{ws.code}</code>
          <p className="mt-1 text-xs text-[var(--workspace-muted)]">{t('People type this on the sign-in page. It never changes.')}</p>
        </div>
        <div className="rounded-xl border border-[var(--workspace-line)] p-3.5">
          <p className="text-xs text-[var(--workspace-muted)]">{t('Owner')}</p>
          <p className="flex items-center gap-1.5 font-semibold"><Crown className="h-4 w-4 text-amber-500" />{ws.owner?.name ?? '—'}</p>
          {ws.owner && <p dir="ltr" className="text-start text-xs text-[var(--workspace-muted)]">@{ws.owner.username}</p>}
        </div>
      </div>
      {isAdmin && (
        <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-500/30 dark:bg-amber-500/5">
          <p className="text-sm font-semibold">{t('Move ownership')}</p>
          <p className="text-sm text-[var(--workspace-muted)]">{t('The new owner becomes an Admin. The owner cannot be removed or lose Admin until ownership moves.')}</p>
          <div className="flex flex-wrap gap-2">
            <Select className="min-w-[220px] flex-1" ariaLabel={t('New owner')} value={newOwner} placeholder={t('Choose a person')}
              options={others.map((m) => ({ value: String(m.user_id), label: `${m.display_name} (@${m.username})` }))}
              onChange={setNewOwner} />
            <button type="button" className="btn-secondary" disabled={!picked || busy}
              onClick={() => picked && confirm(t('Make {name} the owner of this workspace?', { name: picked.display_name }))
                && run(() => accessApi.moveOwnership(picked.user_id), t('Ownership moved')).then(() => setNewOwner(''))}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} {t('Move ownership')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
