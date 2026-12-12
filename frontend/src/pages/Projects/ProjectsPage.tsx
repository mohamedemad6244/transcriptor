import PageArtwork from '../../components/ui/PageArtwork';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AudioLines, Clock, ExternalLink, FolderKanban, Link2, ListTodo, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useDeleteProject, useOdooProjects, useOdooSettings, useProjectProgress, useProjects, useSaveProject } from '../../hooks/useApi';
import Modal from '../../components/ui/Modal';
import EmptyState from '../../components/ui/EmptyState';
import { PROJECT_COLORS, projectChip, projectDot } from '../../components/ui/ProjectBadge';
import { useI18n } from '../../i18n';
import type { AddToast } from '../../App';
import { Project, ProjectColor, ProjectProgress } from '../../types';
import Combobox from '../../components/ui/Combobox';
import Select from '../../components/ui/Select';
import { useAccess, useDepartments } from '../../services/access';

interface ProjectsPageProps {
  onOpen: (id: string) => void;
  addToast: AddToast;
  /** Admins and managers can link projects to Odoo. */
  canUseOdoo?: boolean;
}

function OdooProjectPicker({ value, onChange }: { value: number | null; onChange: (id: number | null, name: string) => void }) {
  const { t } = useI18n();
  const odoo = useOdooProjects(true);
  if (odoo.isLoading) return <p className="flex items-center gap-2 text-xs text-neutral-400"><Loader2 className="h-3.5 w-3.5 animate-spin" /> {t('Loading projects...')}</p>;
  if (odoo.error) return <p className="text-xs text-red-600">{t('Could not load Odoo projects:')} {(odoo.error as Error).message}</p>;
  const all = odoo.data || [];
  return (
    <Combobox
      value={value}
      options={all.map((p) => ({ value: p.id, label: p.name }))}
      onChange={(id) => onChange(id as number | null, all.find((p) => p.id === id)?.name || '')}
      placeholder={t('Not linked')}
      emptyLabel={t('Not linked')}
    />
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
  const [teams, setTeams] = useState<number[]>((project?.departments || []).map((d) => d.id));
  const departments = useDepartments();
  const odooSettings = useOdooSettings(canUseOdoo);
  const odooReady = canUseOdoo && !!odooSettings.data?.url && !!odooSettings.data?.db;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate({ id: project?.id, name, client, color, odoo_project_id: odooId, odoo_project_name: odooName, departments: teams }, {
      onSuccess: () => { addToast('success', project?.id ? t('Project updated') : t('Project created')); onClose(); },
      onError: (err) => addToast('error', t('Save failed'), err.message),
    });
  };

  return (
    <Modal title={project?.id ? t('Edit project') : t('New project')} onClose={onClose} width="max-w-lg">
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
        <div>
          <label className="label">{t('Teams on this project')}</label>
          <div className="flex flex-wrap items-center gap-1.5">
            {teams.map((id) => {
              const d = (departments.data || []).find((x) => x.id === id);
              return (
                <span key={id} className="inline-flex items-center gap-1.5 rounded-full bg-neutral-100 py-0.5 ps-2.5 pe-1 text-xs dark:bg-neutral-800">
                  <span className="h-2 w-2 rounded-full" style={{ background: d?.color }} />{d?.name ?? `#${id}`}
                  <button type="button" aria-label={t('Remove from {name}', { name: d?.name ?? '' })}
                    onClick={() => setTeams(teams.filter((x) => x !== id))} className="rounded-full px-1 hover:text-red-600">×</button>
                </span>
              );
            })}
            {(departments.data || []).some((d) => !teams.includes(d.id)) && (
              <Select className="w-40" size="sm" ariaLabel={t('Add a team')} value="" placeholder={t('+ Team')}
                options={(departments.data || []).filter((d) => !teams.includes(d.id)).map((d) => ({ value: String(d.id), label: d.name }))}
                onChange={(v) => v && setTeams([...teams, Number(v)])} />
            )}
          </div>
          <p className="mt-1 text-xs text-neutral-400">
            {teams.length ? t('Only these teams (and managers) see this project.') : t('No team: everyone in the workspace sees it.')}
          </p>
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
      <Bar label={t('Odoo project progress')} done={data.done} total={data.total} tone="bg-blue-600" />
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
      <header className="page-heading">
        <PageArtwork variant="projects" />
        <div>
          <h1 className="page-title">{t('Projects')}</h1>
          <p className="page-description">{t('Group meetings by client or project to find them and their tasks faster.')}</p>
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

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr))]">
        {projects.map((p) => (
          <div key={p.id} className="card group flex flex-col !rounded-2xl p-5 shadow-sm transition hover:border-blue-300 hover:shadow-md">
            <div className="flex items-center gap-3">
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${projectChip[p.color] ?? projectChip.indigo}`}>
                <FolderKanban className="h-5 w-5" />
              </span>
              <div className="min-w-0 w-full">
                <button onClick={() => navigate(`/meetings?project=${p.id}`)} dir="auto"
                  className="block max-w-full truncate text-start text-lg font-bold text-neutral-900 hover:text-blue-600 dark:text-neutral-100 dark:hover:text-blue-400">
                  {p.name}
                </button>
                {p.client
                  ? <span dir="auto" className="block truncate text-start text-sm text-neutral-500">{p.client}</span>
                  : <span className="block text-sm text-neutral-400">{t('No client')}</span>}
              </div>
            </div>

            <div className="mt-3">
              {p.odoo_project_id ? (
                <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <Link2 className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">Odoo: <span dir="auto">{p.odoo_project_name || `#${p.odoo_project_id}`}</span></span>
                </span>
              ) : canUseOdoo ? (
                <button onClick={() => setEditing(p)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-neutral-300 px-2.5 py-1 text-xs font-medium text-neutral-500 hover:border-blue-400 hover:text-blue-600 dark:border-neutral-700">
                  <Link2 className="h-3.5 w-3.5" /> {t('Link to Odoo')}
                </button>
              ) : null}
            </div>

            {p.odoo_project_id && canUseOdoo ? (
              <ProgressBlock
                loading={progress.isLoading}
                error={progress.error ? (progress.error as Error).message : ''}
                data={progress.data?.[String(p.id)]}
              />
            ) : null}

            {!!p.departments?.length && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {p.departments.map((d) => (
                  <span key={d.id} className="inline-flex items-center gap-1.5 rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                    <span className="h-2 w-2 rounded-full" style={{ background: d.color }} />{d.name}
                  </span>
                ))}
              </div>
            )}

            <div className="my-4 flex flex-wrap items-center gap-x-3 gap-y-1">
              {[
                { icon: <AudioLines className="h-4 w-4" />, value: p.meetings, label: t('Meetings'), tone: 'text-blue-600 dark:text-blue-400' },
                { icon: <Clock className="h-4 w-4" />, value: Math.round(p.minutes), label: t('Minutes'), tone: 'text-sky-600 dark:text-sky-400' },
                { icon: <ListTodo className="h-4 w-4" />, value: p.open_action_items, label: t('Open tasks'), tone: p.open_action_items ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400' },
              ].map((x) => (
                <div key={x.label} className="inline-flex items-center gap-1 text-xs">
                  <span className={`flex ${x.tone}`}>{x.icon}</span>
                  <p className="font-bold tabular-nums text-neutral-900 dark:text-neutral-100">{x.value}</p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">{x.label}</p>
                </div>
              ))}
            </div>

            <div className="mt-auto flex items-center gap-2 border-t border-neutral-100 pt-4 dark:border-neutral-800">
              <button onClick={() => navigate(`/meetings?project=${p.id}`)} className="ms-auto order-last flex items-center gap-2 text-sm font-bold text-blue-700 hover:underline dark:text-blue-300">
                <AudioLines className="h-4 w-4" /> {t('Open meetings')}
              </button>
              <button onClick={() => setEditing(p)} title={t('Edit project')} className="btn-secondary !px-3 !py-2">
                <Pencil className="h-4 w-4" />
              </button>
              <button onClick={() => onDelete(p)} title={t('Delete')}
                className="btn-secondary !px-3 !py-2 hover:!border-red-300 hover:!bg-red-50 hover:!text-red-600 dark:hover:!bg-red-500/10">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {editing !== undefined && <ProjectForm project={editing} onClose={() => setEditing(undefined)} addToast={addToast} canUseOdoo={canUseOdoo} />}
    </div>
  );
}
