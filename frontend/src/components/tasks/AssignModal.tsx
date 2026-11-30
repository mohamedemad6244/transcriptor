import React, { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { useAssignTasks, useOdooProjects, useOdooUsers } from '../../hooks/useApi';
import { DashboardTask } from '../../types';
import { useI18n } from '../../i18n';

interface AssignModalProps {
  tasks: DashboardTask[];
  onClose: () => void;
  onDone: (count: number) => void;
  onError: (message: string) => void;
}

export default function AssignModal({ tasks, onClose, onDone, onError }: AssignModalProps) {
  const { t: tr } = useI18n();
  const projects = useOdooProjects(true);
  const users = useOdooUsers(true);
  const assign = useAssignTasks();

  const [projectId, setProjectId] = useState<number | ''>('');
  const [userId, setUserId] = useState<number | ''>('');
  const [due, setDue] = useState('');
  const [selected, setSelected] = useState<Record<string, boolean>>(
    Object.fromEntries(tasks.map((t) => [t.task, true])),
  );

  useEffect(() => {
    if (projects.error) onError((projects.error as Error).message);
    if (users.error) onError((users.error as Error).message);
  }, [projects.error, users.error]);

  const chosen = tasks.filter((t) => selected[t.task]);
  const meetingIds = [...new Set(chosen.map((t) => t.meeting_id))];

  const submit = async () => {
    if (!projectId || chosen.length === 0) return;
    const assignee = users.data?.find((u) => u.id === userId);
    try {
      // Group by meeting: one request per meeting
      for (const meetingId of meetingIds) {
        const items = chosen
          .filter((t) => t.meeting_id === meetingId)
          .map((t) => ({
            task: t.task,
            description: `From meeting "${t.meeting_title}"${t.time ? ` at ${t.time}` : ''}`,
            odoo_user_id: userId === '' ? null : Number(userId),
            assignee_name: assignee?.name || '',
            due: due || null,
          }));
        await assign.mutateAsync({ meetingId, body: { project_id: Number(projectId), items } });
      }
      onDone(chosen.length);
    } catch (e: any) {
      onError(e?.message || tr('Assignment failed'));
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-neutral-900/50 p-4 dark:bg-black/60" onClick={onClose}>
      <div className="card w-full max-w-lg !rounded-2xl p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">{tr('Assign to Odoo')}</h2>
          <button onClick={onClose} className="icon-btn"><X className="h-5 w-5" /></button>
        </div>

        <div className="mb-4 max-h-48 space-y-1 overflow-y-auto rounded-xl border border-neutral-200 p-3 dark:border-neutral-700">
          {tasks.map((t) => (
            <label key={t.task} className="flex items-center gap-2 text-sm text-neutral-800 dark:text-neutral-200">
              <input
                type="checkbox"
                checked={!!selected[t.task]}
                onChange={(e) => setSelected({ ...selected, [t.task]: e.target.checked })}
              />
              <span className="flex-1" dir="auto" style={{ textAlign: 'start' }}>{t.task}</span>
              <span className="text-xs text-neutral-400">{t.meeting_title}</span>
            </label>
          ))}
        </div>

        <label className="label">{tr('Project')}</label>
        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value === '' ? '' : Number(e.target.value))}
          className="input mb-3"
        >
          <option value="">{projects.isLoading ? tr('Loading projects...') : tr('Choose a project')}</option>
          {(projects.data || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>

        <label className="label">{tr('Assignee')}</label>
        <select
          value={userId}
          onChange={(e) => setUserId(e.target.value === '' ? '' : Number(e.target.value))}
          className="input mb-3"
        >
          <option value="">{users.isLoading ? tr('Loading people...') : tr('Unassigned')}</option>
          {(users.data || []).map((u) => <option key={u.id} value={u.id}>{u.name} ({u.login})</option>)}
        </select>

        <label className="label">{tr('Deadline')}</label>
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="input mb-5" />

        <button onClick={submit} disabled={assign.isPending || !projectId || chosen.length === 0} className="btn-primary w-full">
          {assign.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          {tr(chosen.length === 1 ? 'Assign {n} task' : 'Assign {n} tasks', { n: chosen.length })}
        </button>
      </div>
    </div>
  );
}
