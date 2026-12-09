import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle, CalendarDays, ChevronDown, ClipboardCheck, Clock, Download, FileText, FolderKanban, Loader2, MessageCircleQuestion,
  NotebookPen, Pencil, Printer, Share2, Sparkles, Tag, UserRound, X,
} from 'lucide-react';
import {
  useAddGlossaryTerm, useAsk, useClearChat, useCreateAnalysis, useCreateSummary, useMeeting, useRenameSpeakers, useRetry, useSaveNotes,
  useProjects, useTranslate, useUpdateMeeting, useUpdateSegment,
} from '../../hooks/useApi';
import { apiService } from '../../services/api';
import PlayerPanel from '../../components/meeting/PlayerPanel';
import TranscriptPanel from '../../components/meeting/TranscriptPanel';
import SummaryPanel from '../../components/meeting/SummaryPanel';
import RequirementsPanel from '../../components/meeting/RequirementsPanel';
import NotesPanel from '../../components/meeting/NotesPanel';
import AskPanel from '../../components/meeting/AskPanel';
import StatusBadge from '../../components/meeting/StatusBadge';
import ShareModal from '../../components/meeting/ShareModal';
import { formatTime, parseTime } from '../../utils/time';
import { useI18n } from '../../i18n';
import Select from '../../components/ui/Select';
import AssignModal from '../../components/tasks/AssignModal';
import { useQueryClient } from '@tanstack/react-query';
import type { ActionItem, DashboardTask } from '../../types';

interface MeetingPageProps {
  meetingId: string;
  addToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
  /** Admins and managers can create public share links. */
  canShare?: boolean;
  /** Send tasks to Odoo (false while Odoo is off for the workspace). */
  canAssign?: boolean;
}

type Tab = 'transcript' | 'summary' | 'requirements' | 'notes' | 'ask';

const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
  { key: 'transcript', label: 'Transcript', icon: <FileText className="h-4 w-4" /> },
  { key: 'summary', label: 'Summary', icon: <Sparkles className="h-4 w-4" /> },
  { key: 'requirements', label: 'Requirements', icon: <ClipboardCheck className="h-4 w-4" /> },
  { key: 'notes', label: 'My notes', icon: <NotebookPen className="h-4 w-4" /> },
  { key: 'ask', label: 'Ask', icon: <MessageCircleQuestion className="h-4 w-4" /> },
];

export default function MeetingPage({ meetingId, addToast, canShare = false, canAssign = false }: MeetingPageProps) {
  const { t, locale } = useI18n();
  const { data: meeting, isLoading, isError } = useMeeting(meetingId);
  const updateMeeting = useUpdateMeeting(meetingId);
  const updateSegment = useUpdateSegment(meetingId);
  const addTerm = useAddGlossaryTerm();
  const { data: projects = [] } = useProjects();
  const [shareOpen, setShareOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [tagDraft, setTagDraft] = useState('');
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const summary = useCreateSummary(meetingId);
  const queryClient = useQueryClient();
  const [sendingTask, setSendingTask] = useState<DashboardTask | null>(null);
  const analysis = useCreateAnalysis(meetingId);
  const saveNotes = useSaveNotes(meetingId);
  const translate = useTranslate(meetingId);
  const retry = useRetry(meetingId);
  const renameSpeakers = useRenameSpeakers(meetingId);
  const ask = useAsk(meetingId);
  const clearChat = useClearChat(meetingId);

  // The open tab and the player position live in the URL (?tab=summary&t=83), so a
  // refresh, the back button or a shared link opens the same place.
  const [params, setParams] = useSearchParams();
  const tab: Tab = tabs.some((x) => x.key === params.get('tab')) ? (params.get('tab') as Tab) : 'transcript';
  // Sent tasks: read their stage/deadline from Odoo when the summary is opened.
  const hasSent = !!meeting?.assignments?.length;
  useEffect(() => {
    if (tab !== 'summary' || !canAssign || !hasSent) return;
    apiService.syncOdooTasks()
      .then(() => queryClient.invalidateQueries({ queryKey: ['meeting', meetingId] }))
      .catch(() => { /* Odoo unreachable: keep the last known state */ });
  }, [tab, hasSent]);
  const setTab = (next: Tab) => setParams((p) => { p.set('tab', next); return p; }, { replace: true });
  const startAt = Number(params.get('t') || 0);
  const [currentTime, setCurrentTime] = useState(0);
  const media = useRef<HTMLVideoElement | null>(null);

  const cues = useMemo(() => {
    const byTime = new Map<number, string>();
    for (const item of [...(meeting?.analysis?.requirements || []), ...(meeting?.summary?.action_items || [])]) {
      if (!item.time || !/^(?:\d+:)?\d+:\d{2}$/.test(item.time)) continue;
      const seconds = parseTime(item.time);
      if (!byTime.has(seconds)) byTime.set(seconds, 'task' in item ? item.task : item.text);
    }
    return Array.from(byTime, ([seconds, label]) => ({ seconds, label })).sort((a,b) => a.seconds - b.seconds);
  }, [meeting?.summary, meeting?.analysis]);

  // Jump to ?t= once the media element exists.
  useEffect(() => {
    if (!Number.isFinite(startAt) || startAt < 0 || !media.current) return;
    const el = media.current;
    const go = () => { el.currentTime = startAt; setCurrentTime(startAt); };
    if (el.readyState >= 1) go(); else el.addEventListener('loadedmetadata', go, { once: true });
    return () => el.removeEventListener('loadedmetadata', go);
  }, [startAt, meeting?.id]);

  const seek = (seconds: number) => {
    if (!media.current) return;
    setCurrentTime(seconds);
    media.current.currentTime = seconds;
    media.current.play().catch(() => undefined);
  };

  const openSource = (seconds: number) => {
    seek(seconds);
    setParams(p => { p.set('tab', 'transcript'); p.set('t', String(seconds)); return p; }, { replace: true });
  };

  const onError = (title: string) => (error: Error) => addToast('error', title, error.message);

  if (isLoading) {
    return (
      <div className="flex justify-center py-20 text-neutral-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }
  if (isError || !meeting) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
        {t('This meeting could not be found.')}
      </div>
    );
  }

  const ready = meeting.status === 'transcribed';
  const pct = meeting.progress_total ? Math.round((meeting.progress_done / meeting.progress_total) * 100) : 0;

  const tags = meeting.tags || [];
  const setProject = (value: string) =>
    updateMeeting.mutate(value ? { project_id: Number(value) } : { clear_project: true }, { onError: onError(t('Save failed')) });
  const saveTags = (next: string[]) => updateMeeting.mutate({ tags: next }, { onError: onError(t('Save failed')) });
  const addTag = () => {
    const value = tagDraft.trim();
    if (value && !tags.includes(value)) saveTags([...tags, value]);
    setTagDraft('');
  };
  const exportAs = (format: 'md' | 'txt' | 'docx') => {
    setExportOpen(false);
    apiService.downloadExport(meeting.id, format).catch(onError(t('Export failed')));
  };

  const saveTitle = () => {
    const title = titleDraft.trim();
    setEditingTitle(false);
    if (title && title !== meeting.title) {
      updateMeeting.mutate({ title }, { onError: onError(t('Rename failed')) });
    }
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="w-full min-w-0 sm:flex-1">
          <div className="mb-2 max-w-64">
            <Select
              title={t('Project')}
              value={meeting.project_id ? String(meeting.project_id) : ''}
              onChange={(v) => setProject(v)}
              icon={<FolderKanban className="h-3.5 w-3.5" />}
              triggerClassName="workspace-kicker inline-flex max-w-full items-center gap-2 rounded-md py-1 text-blue-700 hover:underline dark:text-blue-300"
              options={[{ value: '', label: t('No project') }, ...projects.map((p) => ({ value: String(p.id), label: p.name }))]}
            />
          </div>
          {editingTitle ? (
            <input
              autoFocus
              value={titleDraft}
              dir="auto"
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={saveTitle}
              onKeyDown={(e) => { if (e.key === 'Enter') saveTitle(); if (e.key === 'Escape') setEditingTitle(false); }}
              className="input !text-xl !font-semibold"
            />
          ) : (
            <h1 dir="auto" className="page-title group text-start">
              <span className="min-w-0 wrap-anywhere">{meeting.title}</span>
              <button
                onClick={() => { setTitleDraft(meeting.title); setEditingTitle(true); }}
                title={t('Rename meeting')}
                className="icon-btn !p-1 opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </h1>
          )}
          <div className="meeting-meta mt-3 flex flex-wrap items-center gap-3 text-sm text-neutral-600 dark:text-neutral-300">
            <StatusBadge meeting={meeting} />
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-3 w-3" />
              {new Date(meeting.created_at + 'Z').toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}
            </span>
            {meeting.duration ? (
              <span className="inline-flex items-center gap-1.5"><Clock className="h-3 w-3" /> {formatTime(meeting.duration)}</span>
            ) : null}
            {canShare && meeting.owner_name && (
              <span className="inline-flex items-center gap-1.5" title={t('Created by')}><UserRound className="h-3 w-3" /> {meeting.owner_name}</span>
            )}
            {tags.map((tag) => (
              <span key={tag} dir="auto" className="chip bg-neutral-100 dark:bg-neutral-800">
                <Tag className="h-3 w-3" /> {tag}
                <button onClick={() => saveTags(tags.filter((x) => x !== tag))} aria-label={t('Remove')} className="opacity-50 hover:opacity-100">
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            <input
              value={tagDraft}
              dir="auto"
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') addTag(); }}
              onBlur={addTag}
              placeholder={t('+ tag')}
              className="w-24 rounded-full border border-dashed border-neutral-300 bg-transparent px-3 py-1 text-sm outline-none focus:w-40 focus:border-blue-400 dark:border-neutral-700"
            />
          </div>
          {meeting.context && (
            <p dir="auto" className="mt-2 text-start text-sm text-neutral-500 dark:text-neutral-400">{meeting.context}</p>
          )}
        </div>
        {ready && (
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <button onClick={() => setExportOpen((v) => !v)} className="btn-secondary h-10 !px-4">
                <Download className="h-4 w-4 text-blue-600 dark:text-blue-400" /> {t('Export')}
                <ChevronDown className={`h-4 w-4 opacity-60 transition-transform ${exportOpen ? 'rotate-180' : ''}`} />
              </button>
              {exportOpen && (
                <div className="absolute end-0 z-20 mt-2 w-72 overflow-hidden rounded-2xl border border-neutral-200 bg-white p-1.5 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900" onMouseLeave={() => setExportOpen(false)}>
                  {[
                    { key: 'pdf', icon: <Printer className="h-4 w-4" />, tone: 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-300', title: t('PDF report'), hint: t('Summary, tasks, requirements and transcript') },
                    { key: 'docx', icon: <FileText className="h-4 w-4" />, tone: 'bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300', title: t('Word report (.docx)'), hint: t('Editable document') },
                    { key: 'md', icon: <FileText className="h-4 w-4" />, tone: 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300', title: t('Full report (.md)'), hint: t('Markdown text') },
                    { key: 'txt', icon: <FileText className="h-4 w-4" />, tone: 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300', title: t('Transcript (.txt)'), hint: t('Transcript only, with times') },
                  ].map((item) => (
                    <button key={item.key}
                      onClick={() => { if (item.key === 'pdf') { setExportOpen(false); window.open(`/print/${meeting.id}`, '_blank'); } else exportAs(item.key as any); }}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start hover:bg-neutral-50 dark:hover:bg-neutral-800">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${item.tone}`}>{item.icon}</span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-neutral-800 dark:text-neutral-100">{item.title}</span>
                        <span className="block text-xs text-neutral-500 dark:text-neutral-400">{item.hint}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {canShare && (
              <button onClick={() => setShareOpen(true)} className="btn-primary h-10 !px-5">
                <Share2 className="h-4 w-4" /> {t('Share')}
              </button>
            )}
          </div>
        )}
      </header>

      {/* The player stays visible while you read and click through the transcript. */}
      <div className="sticky top-[55px] z-10">
        <PlayerPanel media={media} duration={meeting.duration} segments={meeting.segments} currentTime={currentTime} meetingId={meeting.id} hasVideo={meeting.has_video} onTimeUpdate={setCurrentTime} />
      </div>

      {meeting.status === 'failed' && (
        <div className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">{t('Transcription failed')}</p>
            <p className="mt-1 break-words opacity-90">{meeting.error}</p>
            <button
              onClick={() => retry.mutate(undefined, { onError: onError(t('Retry failed')) })}
              disabled={retry.isPending}
              className="btn-danger mt-3 !py-1.5 text-xs"
            >
              {retry.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} {t('Try again')}
            </button>
          </div>
        </div>
      )}

      {!ready && meeting.status !== 'failed' && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
          <p className="flex items-center gap-2 font-semibold">
            <Loader2 className="h-4 w-4 animate-spin" />
            {meeting.progress_total > 1
              ? t('Transcribing ({done} of {total} parts)', { done: meeting.progress_done, total: meeting.progress_total })
              : t('Transcribing...')}
          </p>
          {meeting.progress_total > 1 && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-blue-100 dark:bg-blue-500/20">
              <div className="h-full bg-blue-600 transition-all dark:bg-blue-400" style={{ width: `${pct}%` }} />
            </div>
          )}
          <p className="mt-2 text-xs opacity-70">
            {t('You can close this page and come back; transcription continues in the background.')}
          </p>
        </div>
      )}

      {ready && (
        <>
          <nav aria-label={t('Meeting')} className="card flex w-full gap-[5px] overflow-x-auto !rounded-[13px] p-[5px]">
            {tabs.map((item) => (
              <button
                key={item.key}
                aria-pressed={tab === item.key}
                onClick={() => setTab(item.key)}
                className={`inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-[13px] py-2.5 text-sm font-semibold transition-all ${
                  tab === item.key
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                {item.icon}
                {t(item.label)}
              </button>
            ))}
          </nav>

          <div key={tab} className="meeting-panel min-w-0">
          {tab === 'transcript' && (
            <TranscriptPanel
              segments={meeting.segments}
              cues={cues}
              segmentsEn={meeting.segments_en}
              translateStatus={meeting.translate_status}
              translateError={meeting.translate_error}
              translating={translate.isPending}
              onTranslate={() => translate.mutate(undefined, { onError: onError(t('Translation failed')) })}
              renaming={renameSpeakers.isPending}
              onRenameSpeakers={(renames) =>
                renameSpeakers.mutate(renames, {
                  onSuccess: () => addToast('success', t('Speakers renamed'), t('Transcript and summary updated.')),
                  onError: onError(t('Rename failed')),
                })
              }
              currentTime={currentTime}
              onSeek={seek}
              savingSegment={updateSegment.isPending}
              onEditSegment={(index, text, done) =>
                updateSegment.mutate({ index, text }, { onSuccess: done, onError: onError(t('Saving the correction failed')) })
              }
              onAddTerm={(term) =>
                addTerm.mutate(term, {
                  onSuccess: () => addToast('success', t('Added to glossary'), t('"{term}" will be spelled this way in new transcripts.', { term })),
                  onError: onError(t('Could not add the term')),
                })
              }
            />
          )}

          {tab === 'summary' && (
            <SummaryPanel
              summary={meeting.summary}
              loading={summary.isPending}
              onGenerate={() => summary.mutate(undefined, { onError: onError(t('Summarization failed')) })}
              onSeek={openSource}
              assignments={meeting.assignments}
              canAssign={canAssign}
              onUpdateItem={async (index, body) => {
                try {
                  const updated = await apiService.updateActionItem(meeting.id, index, body);
                  queryClient.setQueryData(['meeting', meeting.id], updated);
                  queryClient.invalidateQueries({ queryKey: ['dashboard-tasks'] });
                } catch (e: any) {
                  addToast('error', t('Could not save'), e?.message || '');
                }
              }}
              onSend={(a: ActionItem) => setSendingTask({
                meeting_id: meeting.id, meeting_title: meeting.title, project_id: meeting.project_id ?? null,
                task: a.task, owner: a.owner, owner_odoo_user_id: a.odoo_user_id ?? null, due: a.due, time: a.time, assigned: false,
              } as DashboardTask)}
            />
          )}

          {tab === 'requirements' && (
            <RequirementsPanel
              analysis={meeting.analysis}
              loading={analysis.isPending}
              onGenerate={() => analysis.mutate(undefined, { onError: onError(t('Analysis failed')) })}
              onSeek={openSource}
            />
          )}

          {tab === 'notes' && (
            <NotesPanel
              savedNotes={meeting.notes}
              currentTime={currentTime}
              saving={saveNotes.isPending}
              onSave={(notes) => saveNotes.mutate(notes, { onError: onError(t('Saving notes failed')) })}
            />
          )}

          {tab === 'ask' && (
            <AskPanel
              chat={meeting.chat}
              asking={ask.isPending}
              onAsk={(q) => ask.mutate(q, { onError: onError(t('Question failed')) })}
              onClear={() => clearChat.mutate(undefined)}
              onSeek={openSource}
            />
          )}
          </div>
        </>
      )}

      {sendingTask && (
        <AssignModal
          tasks={[sendingTask]}
          defaultOdooProjectId={projects.find((p) => p.id === meeting.project_id)?.odoo_project_id ?? null}
          onClose={() => setSendingTask(null)}
          onDone={() => {
            setSendingTask(null);
            queryClient.invalidateQueries({ queryKey: ['meeting', meeting.id] });
            addToast('success', t('Assigned'), t('{n} task created in Odoo.', { n: 1 }));
          }}
          onError={(m) => addToast('error', 'Odoo', m)}
        />
      )}
      {shareOpen && <ShareModal meetingId={meeting.id} onClose={() => setShareOpen(false)} addToast={addToast} />}
    </div>
  );
}
