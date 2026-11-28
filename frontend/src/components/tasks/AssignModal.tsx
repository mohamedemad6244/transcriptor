import React, { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { useAssignTasks, useOdooProjects, useOdooUsers } from '../../hooks/useApi';
import { DashboardTask } from '../../types';

interface AssignModalProps {
  tasks: DashboardTask[];
  onClose: () => void;
  onDone: (count: number) => void;
  onError: (message: string) => void;
}

export default function AssignModal({ tasks, onClose, onDone, onError }: AssignModalProps) {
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
      onError(e?.message || 'Assignment failed');
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl" dir="ltr" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Assign to Odoo</h2>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="mb-4 max-h-48 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-3">
          {tasks.map((t) => (
            <label key={t.task} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={!!selected[t.task]}
                onChange={(e) => setSelected({ ...selected, [t.task]: e.target.checked })}
              />
              <span className="flex-1">{t.task}</span>
              <span className="text-xs text-slate-400">{t.meeting_title}</span>
            </label>
          ))}
        </div>

        <label className="mb-1 block text-sm text-slate-600">Project</label>
        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value === '' ? '' : Number(e.target.value))}
          className="mb-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
        >
          <option value="">{projects.isLoading ? 'Loading projects...' : 'Choose a project'}</option>
          {(projects.data || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>

        <label className="mb-1 block text-sm text-slate-600">Assignee</label>
        <select
          value={userId}
          onChange={(e) => setUserId(e.target.value === '' ? '' : Number(e.target.value))}
          className="mb-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
        >
          <option value="">{users.isLoading ? 'Loading people...' : 'Unassigned'}</option>
          {(users.data || []).map((u) => <option key={u.id} value={u.id}>{u.name} ({u.login})</option>)}
        </select>

        <label className="mb-1 block text-sm text-slate-600">Deadline</label>
        <input
          type="date"
          value={due}
          onChange={(e) => setDue(e.target.value)}
          className="mb-5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
        />

        <button
          onClick={submit}
          disabled={assign.isPending || !projectId || chosen.length === 0}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {assign.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          Assign {chosen.length} task{chosen.length === 1 ? '' : 's'}
        </button>
      </div>
    </div>
  );
}
