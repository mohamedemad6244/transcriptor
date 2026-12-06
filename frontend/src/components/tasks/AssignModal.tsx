import React, { useEffect, useState } from 'react';
import { ChevronDown, Eye, FileText, Loader2, Pencil, RefreshCw, Send, Sparkles, X } from 'lucide-react';
import Modal from '../ui/Modal';
import Combobox from '../ui/Combobox';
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
  // Preselect the Odoo person / real date chosen in the meeting, when all chosen tasks agree.
  const same = <T,>(values: T[]) => (values.length && values.every((v) => v === values[0]) ? values[0] : null);
  const [userId, setUserId] = useState<number | ''>(same(tasks.map((x) => x.owner_odoo_user_id ?? null)) ?? '');
  const [due, setDue] = useState<string>(same(tasks.map((x) => (x.due && /^\d{4}-\d{2}-\d{2}/.test(x.due) ? x.due.slice(0, 10) : null))) ?? '');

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
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold">{tr('Tasks and their details')} <span className="ms-1 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">{chosen.length}</span></h3>
            <div className="flex items-center gap-2 text-xs">
              <button type="button" onClick={() => setUseAi(!useAi)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition ${useAi ? 'border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-500/40 dark:bg-violet-500/10 dark:text-violet-300' : 'border-neutral-200 text-neutral-500 dark:border-neutral-700'}`}>
                <span className={`relative h-5 w-9 rounded-full transition ${useAi ? 'bg-violet-500' : 'bg-neutral-300 dark:bg-neutral-600'}`}>
                  <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${useAi ? 'start-[1.125rem]' : 'start-0.5'}`} />
                </span>
                <Sparkles className="h-4 w-4" /> {tr('Write details with AI')}
              </button>
              <button onClick={() => loadDrafts(useAi)} disabled={loadingDrafts} className="btn-secondary">
                <RefreshCw className={`h-4 w-4 ${loadingDrafts ? 'animate-spin' : ''}`} /> {tr('Regenerate')}
              </button>
            </div>
          </div>

          {loadingDrafts && (
            <p className="mb-2 flex items-center gap-2 rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> {useAi ? tr('Writing the brief, requirements and acceptance criteria...') : tr('Preparing the details...')}
            </p>
          )}

          <ul className="max-h-[68vh] space-y-3 overflow-y-auto pe-1">
            {chosen.map((task) => {
              const key = keyOf(task);
              const isOpen = open === key;
              return (
                <li key={key} className={`overflow-hidden rounded-2xl border shadow-sm transition ${isOpen ? 'border-blue-300 ring-4 ring-blue-500/10 dark:border-blue-500/40' : 'border-neutral-200 hover:border-blue-200 dark:border-neutral-700'}`}>
                  <div dir={/[\u0600-\u06FF]/.test(task.task.slice(0, 40)) ? 'rtl' : 'ltr'} className={`flex items-center gap-3 px-4 py-3.5 ${isOpen ? 'bg-blue-50/60 dark:bg-blue-500/5' : ''}`}>
                    <button onClick={() => setOpen(isOpen ? null : key)} className="flex min-w-0 flex-1 items-center gap-3 text-start">
                      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${isOpen ? 'bg-blue-600 text-white' : 'bg-neutral-100 text-neutral-500 dark:bg-neutral-800'}`}><ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? '' : '-rotate-90 rtl:rotate-90'}`} /></span>
                      <span className="min-w-0">
                        <span className="block text-start text-base font-semibold leading-7">{task.task}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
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
                    <div className="border-t border-neutral-100 p-4 dark:border-neutral-800">
                      <div className="mb-3 inline-flex gap-1 rounded-xl border border-neutral-200 bg-neutral-50 p-1 text-sm dark:border-neutral-700 dark:bg-neutral-800/50">
                        <button onClick={() => setPreview(false)} className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold transition ${!preview ? 'bg-white text-blue-700 shadow-sm dark:bg-neutral-900 dark:text-blue-300' : 'text-neutral-500'}`}>
                          <Pencil className="h-4 w-4" /> {tr('Edit (Markdown)')}
                        </button>
                        <button onClick={() => setPreview(true)} className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold transition ${preview ? 'bg-white text-blue-700 shadow-sm dark:bg-neutral-900 dark:text-blue-300' : 'text-neutral-500'}`}>
                          <Eye className="h-4 w-4" /> {tr('Preview')}
                        </button>
                      </div>
                      {preview ? (
                        <div
                          dir="auto" className="odoo-preview max-h-[50vh] overflow-y-auto overflow-x-hidden break-words rounded-xl border border-neutral-200 bg-white p-5 shadow-inner text-[15px] dark:border-neutral-700 dark:bg-neutral-800/30"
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
        <div className="space-y-5 rounded-2xl border border-neutral-200 bg-slate-50 p-5 shadow-sm dark:border-neutral-700 dark:bg-neutral-900 lg:sticky lg:top-0 lg:self-start">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{tr('Where it goes')}</p>
          <div>
            <label className="label">{tr('Odoo project')}</label>
            <Combobox
              value={projectId === '' ? null : projectId}
              loading={projects.isLoading}
              options={(projects.data || []).map((p) => ({ value: p.id, label: p.name }))}
              onChange={(v) => setProjectId(v === null ? '' : Number(v))}
              placeholder={tr('Choose a project')}
            />
          </div>
          <div>
            <label className="label">{tr('Assignee')}</label>
            <Combobox
              value={userId === '' ? null : userId}
              loading={users.isLoading}
              options={(users.data || []).map((u) => ({ value: u.id, label: u.name, hint: u.login }))}
              onChange={(v) => setUserId(v === null ? '' : Number(v))}
              placeholder={tr('Unassigned')}
              emptyLabel={tr('Unassigned')}
            />
          </div>
          <div>
            <label className="label">{tr('Deadline')}</label>
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="input !rounded-xl !py-2.5 shadow-sm" />
          </div>
          <button onClick={submit} disabled={assign.isPending || loadingDrafts || !projectId || chosen.length === 0} className="btn-primary w-full !py-3 text-base">
            {assign.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {tr(chosen.length === 1 ? 'Send {n} task to Odoo' : 'Send {n} tasks to Odoo', { n: chosen.length })}
          </button>
        </div>
      </div>
    </Modal>
  );
}
