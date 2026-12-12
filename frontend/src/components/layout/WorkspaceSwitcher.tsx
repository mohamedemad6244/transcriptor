import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronsUpDown, Loader2, Plus } from 'lucide-react';
import Modal from '../ui/Modal';
import { useI18n } from '../../i18n';
import { accessApi, enterWorkspace, useAccess } from '../../services/access';

const COLORS = ['#155dfc', '#00bc7d', '#fe9a00', '#ff2056', '#8e51ff', '#00a6f4'];

function initial(name: string) {
  return (name.trim()[0] || 'W').toUpperCase();
}

/** The sidebar workspace card: shows the current workspace and switches between them. */
export default function WorkspaceSwitcher() {
  const { t } = useI18n();
  const { me, can } = useAccess();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  const current = me?.workspace;
  const switchTo = async (id: number) => {
    if (id === current?.id) { setOpen(false); return; }
    setBusy(id);
    try {
      enterWorkspace((await accessApi.switchWorkspace(id)).token);
    } catch {
      setBusy(null);
    }
  };

  return (
    <div ref={box} className="relative">
      <button type="button" className="studio-workspace w-[calc(100%-16px)] text-start" aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen((o) => !o)}>
        <span aria-hidden="true" style={current ? { background: current.color, color: '#fff' } : undefined}>{initial(current?.name || 'M')}</span>
        <div className="min-w-0 flex-1">
          <strong className="block truncate">{current?.name || 'MeetScribe'}</strong>
          <small>{me?.role.name ? `${me.role.name}${me.department ? ' · ' + me.department.name + ((me.departments?.length || 0) > 1 ? ` +${(me.departments?.length || 1) - 1}` : '') : ''}` : t('Meeting workspace')}</small>
        </div>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-[var(--workspace-muted)]" />
      </button>

      {open && (
        <div role="menu" aria-label={t('Workspaces')} className="ws-menu">
          <p className="px-2 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--workspace-muted)]">{t('Your workspaces')}</p>
          {(me?.workspaces || []).map((w) => (
            <button key={w.id} type="button" role="menuitem" aria-current={w.id === current?.id} onClick={() => switchTo(w.id)}>
              <span className="ws-tile" style={{ background: w.color }}>{initial(w.name)}</span>
              <span className="min-w-0 flex-1"><strong className="block truncate">{w.name}</strong>
                <small className="text-xs text-[var(--workspace-muted)]">{w.role} · <span dir="ltr">{w.code}</span></small></span>
              {busy === w.id ? <Loader2 className="h-4 w-4 animate-spin" /> : w.id === current?.id && <Check className="h-4 w-4 text-[var(--workspace-link)]" />}
            </button>
          ))}
          {can('workspace.settings') && <>
            <div className="my-1.5 h-px bg-[var(--workspace-line)]" />
            <button type="button" role="menuitem" className="font-semibold" onClick={() => { setOpen(false); setCreating(true); }}>
              <Plus className="h-4 w-4" /> {t('Create workspace')}
            </button>
          </>}
        </div>
      )}
      {creating && <CreateWorkspaceModal onClose={() => setCreating(false)} />}
    </div>
  );
}

function CreateWorkspaceModal({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLORS[1]);
  const [departments, setDepartments] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError('');
    try {
      const created = await accessApi.createWorkspace({ name: name.trim(), color, with_departments: departments });
      enterWorkspace(created.token);
    } catch (err: any) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <Modal title={t('Create workspace')} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-[var(--workspace-muted)]">
          {t('A separate place with its own people, meetings, roles and Odoo. You will be its Admin.')}
        </p>
        <label className="block">
          <span className="label">{t('Name')}</span>
          <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme client delivery" />
        </label>
        <div>
          <span className="label">{t('Color')}</span>
          <div className="flex gap-2">
            {COLORS.map((c) => (
              <button key={c} type="button" aria-label={c} aria-pressed={color === c} onClick={() => setColor(c)}
                className="h-7 w-7 rounded-lg" style={{ background: c, boxShadow: color === c ? '0 0 0 2px #fff, 0 0 0 4px #155dfc' : undefined }} />
            ))}
          </div>
        </div>
        <label className="flex items-start gap-2.5 text-sm">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-blue-600" checked={departments} onChange={(e) => setDepartments(e.target.checked)} />
          {t('Start with departments HR, Operations, Marketing, Sales and AI team')}
        </label>
        <p className="text-sm text-[var(--workspace-muted)]">{t('Odoo starts off. Turn it on later in Settings → Odoo connection.')}</p>
        {error && <p className="text-sm text-red-700 dark:text-red-300">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>{t('Cancel')}</button>
          <button className="btn-primary" disabled={saving || !name.trim()}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} {t('Create workspace')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
