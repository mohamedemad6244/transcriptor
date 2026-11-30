import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Eye, FileText, Loader2, Pencil, RefreshCw, Send, Sparkles, X } from 'lucide-react';
import Modal from '../ui/Modal';
import { useAssignTasks, useOdooProjects, useOdooUsers } from '../../hooks/useApi';
import { apiService } from '../../services/api';
import { markdownToHtml } from '../../utils/markdown';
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

const keyOf = (t: DashboardTask) => `${t.meeting_id}::${t.task}`;

/**
 * Send the chosen action items to Odoo as tasks. Each task gets a detailed Markdown
 * description (brief, requirements, acceptance criteria, source, quote) that can be
 * edited here; the backend turns it into HTML for Odoo.
 */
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

  const [details, setDetails] = useState<Record<string, string>>({});
  const [aiUsed, setAiUsed] = useState<Record<string, boolean>>({});
  const [loadingDrafts, setLoadingDrafts] = useState(false);
  const [useAi, setUseAi] = useState(true);
  const [open, setOpen] = useState<string | null>(tasks.length === 1 ? keyOf(tasks[0]) : null);
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    if (projects.error) onError((projects.error as Error).message);
    if (users.error) onError((users.error as Error).message);
  }, [projects.error, users.error]);

  // One draft request per meeting (the AI reads that meeting's transcript once).
  const loadDrafts = async (withAi: boolean) => {
    setLoadingDrafts(true);
    try {
      const byMeeting = new Map<string, DashboardTask[]>();
      for (const task of tasks) byMeeting.set(task.meeting_id, [...(byMeeting.get(task.meeting_id) || []), task]);
      const results = await Promise.all([...byMeeting.entries()].map(([meetingId, list]) =>
        apiService.getTaskDrafts(meetingId, list.map((x) => x.task), withAi).then((drafts) => ({ meetingId, drafts }))));
      const nextDetails: Record<string, string> = {};
      const nextAi: Record<string, boolean> = {};
      for (const { meetingId, drafts } of results) {
        for (const draft of drafts) {
          nextDetails[`${meetingId}::${draft.task}`] = draft.markdown;
          nextAi[`${meetingId}::${draft.task}`] = draft.ai;
        }
      }
      setDetails(nextDetails);
      setAiUsed(nextAi);
    } catch (e: any) {
      onError(e?.message || tr('Could not prepare the task details'));
    } finally {
      setLoadingDrafts(false);
    }
  };

  useEffect(() => { loadDrafts(useAi); }, []);

  const projectOptions = useMemo(() => {
    const all = projects.data || [];
    const q = projectFilter.trim().toLowerCase();
    return q ? all.filter((p) => p.name.toLowerCase().includes(q) || p.id === projectId) : all;
  }, [projects.data, projectFilter, projectId]);

  const submit = async () => {
    if (!projectId || chosen.length === 0) return;
    const assignee = users.data?.find((u) => u.id === userId);
    try {
      for (const meetingId of [...new Set(chosen.map((t) => t.meeting_id))]) {
        const items = chosen
          .filter((t) => t.meeting_id === meetingId)
          .map((t) => ({
            task: t.task,
            description: details[keyOf(t)] || `From meeting "${t.meeting_title}"${t.time ? ` at ${t.time}` : ''}`,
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
    <Modal title={tr('Send to Odoo')} onClose={onClose} width="max-w-6xl">
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        {/* Tasks with their details */}
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{tr('Tasks and their details')}</h3>
            <div className="flex items-center gap-2 text-xs">
              <label className="flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300">
                <input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} />
                <Sparkles className="h-3.5 w-3.5 text-violet-500" /> {tr('Write details with AI')}
              </label>
              <button onClick={() => loadDrafts(useAi)} disabled={loadingDrafts} className="btn-secondary !px-2 !py-1 text-xs">
                <RefreshCw className={`h-3.5 w-3.5 ${loadingDrafts ? 'animate-spin' : ''}`} /> {tr('Regenerate')}
              </button>
            </div>
          </div>

          {loadingDrafts && (
            <p className="mb-2 flex items-center gap-2 rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> {useAi ? tr('Writing the brief, requirements and acceptance criteria...') : tr('Preparing the details...')}
            </p>
          )}

          <ul className="max-h-[68vh] space-y-2 overflow-y-auto pe-1">
            {chosen.map((task) => {
              const key = keyOf(task);
              const isOpen = open === key;
              return (
                <li key={key} className={`rounded-xl border ${isOpen ? 'border-indigo-300 dark:border-indigo-500/40' : 'border-neutral-200 dark:border-neutral-700'}`}>
                  <div className="flex items-start gap-2 px-3 py-2">
                    <button onClick={() => setOpen(isOpen ? null : key)} className="flex min-w-0 flex-1 items-start gap-2 text-start">
                      <ChevronDown className={`mt-0.5 h-4 w-4 shrink-0 text-neutral-400 transition-transform ${isOpen ? '' : '-rotate-90 rtl:rotate-90'}`} />
                      <span className="min-w-0">
                        <span dir="auto" className="block text-start text-[15px] font-semibold">{task.task}</span>
                        <span className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-400">
                          <span dir="auto" className="truncate">{task.meeting_title}</span>
                          {details[key] && (
                            <span className={`chip !px-1.5 !py-0 ${aiUsed[key] ? 'bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300' : 'bg-neutral-100 dark:bg-neutral-800'}`}>
                              <FileText className="h-3 w-3" /> {aiUsed[key] ? tr('Detailed by AI') : tr('Basic details')}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                    {chosen.length > 1 && (
                      <button onClick={() => setChosen(chosen.filter((x) => x !== task))} title={tr('Remove')} className="icon-btn !p-1">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {isOpen && (
                    <div className="border-t border-neutral-100 p-3 dark:border-neutral-800">
                      <div className="mb-2 flex gap-1 text-xs">
                        <button onClick={() => setPreview(false)} className={`chip ${!preview ? 'bg-indigo-600 text-white' : 'bg-neutral-100 dark:bg-neutral-800'}`}>
                          <Pencil className="h-3 w-3" /> {tr('Edit (Markdown)')}
                        </button>
                        <button onClick={() => setPreview(true)} className={`chip ${preview ? 'bg-indigo-600 text-white' : 'bg-neutral-100 dark:bg-neutral-800'}`}>
                          <Eye className="h-3 w-3" /> {tr('Preview')}
                        </button>
                      </div>
                      {preview ? (
                        <div
                          className="odoo-preview max-h-[50vh] overflow-y-auto overflow-x-hidden break-words rounded-lg border border-neutral-200 bg-neutral-50/50 p-4 text-[15px] dark:border-neutral-700 dark:bg-neutral-800/30"
                          dangerouslySetInnerHTML={{ __html: markdownToHtml(details[key] || '') }}
                        />
                      ) : (
                        <textarea
                          dir="auto"
                          rows={16}
                          value={details[key] || ''}
                          onChange={(e) => setDetails({ ...details, [key]: e.target.value })}
                          className="input font-mono !text-sm !leading-7"
                          placeholder={loadingDrafts ? tr('Preparing the details...') : ''}
                        />
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        {/* Where it goes */}
        <div className="space-y-4 rounded-xl bg-neutral-50 p-4 dark:bg-neutral-800/40 lg:self-start">
          <div>
            <label className="label">{tr('Odoo project')}</label>
            <input dir="auto" value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}
              placeholder={tr('Search {n} Odoo projects', { n: projects.data?.length ?? 0 })} className="input mb-2 !py-1.5 text-sm" />
            <select value={projectId} onChange={(e) => setProjectId(e.target.value === '' ? '' : Number(e.target.value))} className="input">
              <option value="">{projects.isLoading ? tr('Loading projects...') : tr('Choose a project')}</option>
              {projectOptions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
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
          <button onClick={submit} disabled={assign.isPending || loadingDrafts || !projectId || chosen.length === 0} className="btn-primary w-full">
            {assign.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {tr(chosen.length === 1 ? 'Send {n} task to Odoo' : 'Send {n} tasks to Odoo', { n: chosen.length })}
          </button>
        </div>
      </div>
    </Modal>
  );
}
