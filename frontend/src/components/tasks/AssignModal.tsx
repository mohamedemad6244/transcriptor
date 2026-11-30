import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Send, X } from 'lucide-react';
import Modal from '../ui/Modal';
import { useAssignTasks, useOdooProjects, useOdooUsers } from '../../hooks/useApi';
import { DashboardTask } from '../../types';
import { useI18n } from '../../i18n';

interface AssignModalProps {
  tasks: DashboardTask[];
  onClose: () => void;
  onDone: (count: number) => void;
  onError: (message: string) => void;
  /** Odoo project to preselect (from the MeetScribe project the meetings belong to). */
  defaultOdooProjectId?: number | null;
}

/** Send the chosen action items to Odoo as tasks, with one project, assignee and deadline. */
export default function AssignModal({ tasks, onClose, onDone, onError, defaultOdooProjectId = null }: AssignModalProps) {
  const { t: tr } = useI18n();
  const projects = useOdooProjects(true);
  const users = useOdooUsers(true);
  const assign = useAssignTasks();

  const [chosen, setChosen] = useState<DashboardTask[]>(tasks);
  const [projectId, setProjectId] = useState<number | ''>(defaultOdooProjectId ?? '');
  const [projectFilter, setProjectFilter] = useState('');
  const [userId, setUserId] = useState<number | ''>('');
  const [due, setDue] = useState('');

  useEffect(() => {
    if (projects.error) onError((projects.error as Error).message);
    if (users.error) onError((users.error as Error).message);
  }, [projects.error, users.error]);

  const projectOptions = useMemo(() => {
    const all = projects.data || [];
    const q = projectFilter.trim().toLowerCase();
    return q ? all.filter((p) => p.name.toLowerCase().includes(q) || p.id === projectId) : all;
  }, [projects.data, projectFilter, projectId]);

  const submit = async () => {
    if (!projectId || chosen.length === 0) return;
    const assignee = users.data?.find((u) => u.id === userId);
    try {
      // one request per meeting, as the API stores assignments on the meeting
      for (const meetingId of [...new Set(chosen.map((t) => t.meeting_id))]) {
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
    <Modal title={tr('Send to Odoo')} onClose={onClose} width="max-w-xl">
      <div className="mb-4 max-h-52 space-y-1.5 overflow-y-auto rounded-xl border border-neutral-200 p-2 dark:border-neutral-700">
        {chosen.map((task) => (
          <div key={`${task.meeting_id}-${task.task}`} className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
            <span className="min-w-0 flex-1">
              <span dir="auto" className="block text-start text-neutral-800 dark:text-neutral-200">{task.task}</span>
              <span dir="auto" className="block truncate text-start text-xs text-neutral-400">{task.meeting_title}</span>
            </span>
            {chosen.length > 1 && (
              <button onClick={() => setChosen(chosen.filter((x) => x !== task))} title={tr('Remove')} className="icon-btn !p-1">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>

      <label className="label">{tr('Odoo project')}</label>
      <input
        dir="auto"
        value={projectFilter}
        onChange={(e) => setProjectFilter(e.target.value)}
        placeholder={tr('Search {n} Odoo projects', { n: projects.data?.length ?? 0 })}
        className="input mb-2 !py-1.5 text-sm"
      />
      <select
        value={projectId}
        onChange={(e) => setProjectId(e.target.value === '' ? '' : Number(e.target.value))}
        className="input mb-3"
      >
        <option value="">{projects.isLoading ? tr('Loading projects...') : tr('Choose a project')}</option>
        {projectOptions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">{tr('Assignee')}</label>
          <select value={userId} onChange={(e) => setUserId(e.target.value === '' ? '' : Number(e.target.value))} className="input">
            <option value="">{users.isLoading ? tr('Loading people...') : tr('Unassigned')}</option>
            {(users.data || []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">{tr('Deadline')}</label>
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="input" />
        </div>
      </div>

      <button onClick={submit} disabled={assign.isPending || !projectId || chosen.length === 0} className="btn-primary mt-5 w-full justify-center">
        {assign.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        {tr(chosen.length === 1 ? 'Send {n} task to Odoo' : 'Send {n} tasks to Odoo', { n: chosen.length })}
      </button>
    </Modal>
  );
}
