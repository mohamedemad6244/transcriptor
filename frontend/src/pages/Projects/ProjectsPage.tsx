import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, FolderKanban, ListTodo, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useDeleteProject, useProjects, useSaveProject } from '../../hooks/useApi';
import Modal from '../../components/ui/Modal';
import EmptyState from '../../components/ui/EmptyState';
import { PROJECT_COLORS, projectDot } from '../../components/ui/ProjectBadge';
import { useI18n } from '../../i18n';
import type { AddToast } from '../../App';
import { Project, ProjectColor } from '../../types';

interface ProjectsPageProps {
  onOpen: (id: string) => void;
  addToast: AddToast;
}

function ProjectForm({ project, onClose, addToast }: { project: Partial<Project> | null; onClose: () => void; addToast: AddToast }) {
  const { t } = useI18n();
  const save = useSaveProject();
  const [name, setName] = useState(project?.name ?? '');
  const [client, setClient] = useState(project?.client ?? '');
  const [color, setColor] = useState<ProjectColor>((project?.color as ProjectColor) ?? 'indigo');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate({ id: project?.id, name, client, color }, {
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
        <button type="submit" disabled={!name.trim() || save.isPending} className="btn-primary w-full justify-center">
          {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />} {t('Save')}
        </button>
      </form>
    </Modal>
  );
}

export default function ProjectsPage({ addToast }: ProjectsPageProps) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { data: projects = [], isLoading } = useProjects();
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
              </button>
              <div className="flex opacity-0 transition-opacity group-hover:opacity-100">
                <button onClick={() => setEditing(p)} title={t('Edit project')} className="icon-btn !p-1"><Pencil className="h-3.5 w-3.5" /></button>
                <button onClick={() => onDelete(p)} title={t('Delete')} className="icon-btn !p-1 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            </div>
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

      {editing !== undefined && <ProjectForm project={editing} onClose={() => setEditing(undefined)} addToast={addToast} />}
    </div>
  );
}
