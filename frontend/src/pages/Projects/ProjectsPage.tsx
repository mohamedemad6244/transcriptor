import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, ExternalLink, FolderKanban, Link2, ListTodo, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useDeleteProject, useOdooProjects, useOdooSettings, useProjectProgress, useProjects, useSaveProject } from '../../hooks/useApi';
import Modal from '../../components/ui/Modal';
import EmptyState from '../../components/ui/EmptyState';
import { PROJECT_COLORS, projectDot } from '../../components/ui/ProjectBadge';
import { useI18n } from '../../i18n';
import type { AddToast } from '../../App';
import { Project, ProjectColor, ProjectProgress } from '../../types';

interface ProjectsPageProps {
  onOpen: (id: string) => void;
  addToast: AddToast;
  /** Admins and managers can link projects to Odoo. */
  canUseOdoo?: boolean;
}

function OdooProjectPicker({ value, onChange }: { value: number | null; onChange: (id: number | null, name: string) => void }) {
  const { t } = useI18n();
  const odoo = useOdooProjects(true);
  const [filter, setFilter] = useState('');
  if (odoo.isLoading) return <p className="flex items-center gap-2 text-xs text-neutral-400"><Loader2 className="h-3.5 w-3.5 animate-spin" /> {t('Loading projects...')}</p>;
  if (odoo.error) return <p className="text-xs text-red-600">{t('Could not load Odoo projects:')} {(odoo.error as Error).message}</p>;
  const all = odoo.data || [];
  const shown = all.filter((p) => !filter || p.name.toLowerCase().includes(filter.toLowerCase()) || p.id === value);
  return (
    <div className="space-y-2">
      <input dir="auto" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t('Search {n} Odoo projects', { n: all.length })} className="input !py-1.5 text-sm" />
      <select
        value={value ?? ''}
        onChange={(e) => {
          const id = e.target.value ? Number(e.target.value) : null;
          onChange(id, all.find((p) => p.id === id)?.name || '');
        }}
        className="input"
      >
        <option value="">{t('Not linked')}</option>
        {shown.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </div>
  );
}

function ProjectForm({ project, onClose, addToast, canUseOdoo }: { project: Partial<Project> | null; onClose: () => void; addToast: AddToast; canUseOdoo: boolean }) {
  const { t } = useI18n();
  const save = useSaveProject();
  const [name, setName] = useState(project?.name ?? '');
  const [client, setClient] = useState(project?.client ?? '');
  const [color, setColor] = useState<ProjectColor>((project?.color as ProjectColor) ?? 'indigo');
  const [odooId, setOdooId] = useState<number | null>(project?.odoo_project_id ?? null);
  const [odooName, setOdooName] = useState(project?.odoo_project_name ?? '');
  const odooSettings = useOdooSettings(canUseOdoo);
  const odooReady = canUseOdoo && !!odooSettings.data?.url && !!odooSettings.data?.db;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate({ id: project?.id, name, client, color, odoo_project_id: odooId, odoo_project_name: odooName }, {
      onSuccess: () => { addToast('success', project?.id ? t('Project updated') : t('Project created')); onClose(); },
      onError: (err) => addToast('error', t('Save failed'), err.message),
    });
  };

  return (
    <Modal title={project?.id ? t('Edit project') : t('New project')} onClose={onClose} width="max-w-md">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label">{t('Project name')}</label>
          <input autoFocus dir="auto" value={name} onChange={(e) => setName(e.target.value)} className="input" placeholder={t('e.g. HR system')} />
        </div>
        <div>
          <label className="label">{t('Client (optional)')}</label>
          <input dir="auto" value={client} onChange={(e) => setClient(e.target.value)} className="input" />
        </div>
        <div>
          <label className="label">{t('Color')}</label>
          <div className="flex gap-2">
            {PROJECT_COLORS.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setColor(c)}
                aria-label={c}
                className={`h-7 w-7 rounded-full ${projectDot[c]} ${color === c ? 'ring-2 ring-offset-2 ring-neutral-400 dark:ring-offset-neutral-900' : ''}`}
              />
            ))}
          </div>
        </div>
        {canUseOdoo && (
          <div>
            <label className="label">{t('Odoo project (tasks are sent here)')}</label>
            {odooReady ? (
              <OdooProjectPicker value={odooId} onChange={(id, n) => { setOdooId(id); setOdooName(n); }} />
            ) : (
              <p className="text-xs text-neutral-400">{t('Connect Odoo in Settings first.')}</p>
            )}
          </div>
        )}
        <button type="submit" disabled={!name.trim() || save.isPending} className="btn-primary w-full justify-center">
          {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />} {t('Save')}
        </button>
      </form>
    </Modal>
  );
}

function Bar({ label, done, total, tone }: { label: string; done: number; total: number; tone: string }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-xs">
        <span className="text-neutral-500">{label}</span>
        <span className="font-medium tabular-nums">{done}/{total} · {pct}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
        <div className={`h-full rounded-full transition-all ${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Progress from Odoo: the whole linked project, and the tasks sent from this project's meetings. */
function ProgressBlock({ loading, error, data }: { loading: boolean; error: string; data?: ProjectProgress }) {
  const { t } = useI18n();
  if (loading) return <p className="mt-4 flex items-center gap-1.5 text-xs text-neutral-400"><Loader2 className="h-3.5 w-3.5 animate-spin" /> {t('Loading progress from Odoo...')}</p>;
  if (error) return <p className="mt-4 text-xs text-neutral-400" title={error}>{t('Progress unavailable (Odoo)')}</p>;
  if (!data) return null;
  return (
    <div className="mt-4 space-y-2.5">
      <Bar label={t('Odoo project progress')} done={data.done} total={data.total} tone="bg-gradient-to-r from-indigo-500 to-violet-500" />
      {data.meeting_tasks > 0 && (
        <Bar label={t('Tasks sent from meetings')} done={data.meeting_tasks_done} total={data.meeting_tasks} tone="bg-emerald-500" />
      )}
    </div>
  );
}

export default function ProjectsPage({ addToast, canUseOdoo = false }: ProjectsPageProps) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { data: projects = [], isLoading } = useProjects();
  const progress = useProjectProgress(canUseOdoo && projects.some((p) => p.odoo_project_id));
  const remove = useDeleteProject();
  const [editing, setEditing] = useState<Partial<Project> | null | undefined>(undefined);

  const onDelete = (p: Project) => {
    if (confirm(t('Delete the project "{name}"? Its meetings are kept, without a project.', { name: p.name }))) {
      remove.mutate(p.id, { onSuccess: () => addToast('info', t('Deleted'), p.name) });
    }
  };

  return (
    <div>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-neutral-900 dark:text-neutral-100">
            <FolderKanban className="h-5 w-5 text-indigo-600 dark:text-indigo-400" /> {t('Projects')}
          </h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{t('Group meetings by client or project to find them and their tasks faster.')}</p>
        </div>
        <button onClick={() => setEditing(null)} className="btn-primary"><Plus className="h-4 w-4" /> {t('New project')}</button>
      </header>

      {isLoading && <div className="flex justify-center py-16 text-neutral-400"><Loader2 className="h-5 w-5 animate-spin" /></div>}
      {!isLoading && projects.length === 0 && (
        <EmptyState
          icon={<FolderKanban className="h-5 w-5" />}
          title={t('No projects yet')}
          description={t('Create a project, then pick it when you upload a meeting or from the meeting page.')}
          action={<button onClick={() => setEditing(null)} className="btn-primary mt-4"><Plus className="h-4 w-4" /> {t('New project')}</button>}
        />
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <div key={p.id} className="card group flex flex-col p-4">
            <div className="flex items-start gap-3">
              <span className={`mt-1 h-3 w-3 shrink-0 rounded-full ${projectDot[p.color] ?? projectDot.indigo}`} />
              <button onClick={() => navigate(`/meetings?project=${p.id}`)} className="min-w-0 flex-1 text-start">
                <span dir="auto" className="block truncate text-start font-medium text-neutral-900 hover:text-indigo-600 dark:text-neutral-100 dark:hover:text-indigo-400">{p.name}</span>
                {p.client && <span dir="auto" className="block truncate text-start text-xs text-neutral-500">{p.client}</span>}
                {p.odoo_project_id ? (
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">
                    <Link2 className="h-3 w-3" /> Odoo: <span dir="auto">{p.odoo_project_name || `#${p.odoo_project_id}`}</span>
                  </span>
                ) : canUseOdoo ? (
                  <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-neutral-400"><ExternalLink className="h-3 w-3" /> {t('Not linked to Odoo')}</span>
                ) : null}
              </button>
              <div className="flex opacity-0 transition-opacity group-hover:opacity-100">
                <button onClick={() => setEditing(p)} title={t('Edit project')} className="icon-btn !p-1"><Pencil className="h-3.5 w-3.5" /></button>
                <button onClick={() => onDelete(p)} title={t('Delete')} className="icon-btn !p-1 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            </div>
            {p.odoo_project_id && canUseOdoo ? (
              <ProgressBlock
                loading={progress.isLoading}
                error={progress.error ? (progress.error as Error).message : ''}
                data={progress.data?.[String(p.id)]}
              />
            ) : null}
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-neutral-50 py-2 dark:bg-neutral-800/50">
                <p className="text-lg font-semibold tabular-nums">{p.meetings}</p>
                <p className="text-[11px] text-neutral-500">{t('Meetings')}</p>
              </div>
              <div className="rounded-lg bg-neutral-50 py-2 dark:bg-neutral-800/50">
                <p className="flex items-center justify-center gap-1 text-lg font-semibold tabular-nums"><Clock className="h-3.5 w-3.5 text-neutral-400" />{Math.round(p.minutes)}</p>
                <p className="text-[11px] text-neutral-500">{t('Minutes')}</p>
              </div>
              <button onClick={() => navigate(`/tasks`)} className="rounded-lg bg-neutral-50 py-2 hover:bg-amber-50 dark:bg-neutral-800/50">
                <p className="flex items-center justify-center gap-1 text-lg font-semibold tabular-nums"><ListTodo className="h-3.5 w-3.5 text-neutral-400" />{p.open_action_items}</p>
                <p className="text-[11px] text-neutral-500">{t('Open tasks')}</p>
              </button>
            </div>
          </div>
        ))}
      </div>

      {editing !== undefined && <ProjectForm project={editing} onClose={() => setEditing(undefined)} addToast={addToast} canUseOdoo={canUseOdoo} />}
    </div>
  );
}
