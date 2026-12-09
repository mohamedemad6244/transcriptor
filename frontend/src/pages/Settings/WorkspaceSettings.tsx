import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useI18n } from '../../i18n';
import type { AddToast } from '../../App';
import { accessApi, useAccess } from '../../services/access';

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
