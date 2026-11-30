import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle, ArrowLeft, CalendarDays, ChevronDown, ClipboardCheck, Clock, Download, FileText, FolderKanban, Loader2, MessageCircleQuestion,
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
import { projectChip } from '../../components/ui/ProjectBadge';
import { formatTime } from '../../utils/time';
import { useI18n } from '../../i18n';

interface MeetingPageProps {
  meetingId: string;
  addToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
  /** Admins and managers can create public share links. */
  canShare?: boolean;
}

type Tab = 'transcript' | 'summary' | 'requirements' | 'notes' | 'ask';

const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
  { key: 'transcript', label: 'Transcript', icon: <FileText className="h-4 w-4" /> },
  { key: 'summary', label: 'Summary', icon: <Sparkles className="h-4 w-4" /> },
  { key: 'requirements', label: 'Requirements', icon: <ClipboardCheck className="h-4 w-4" /> },
  { key: 'notes', label: 'My notes', icon: <NotebookPen className="h-4 w-4" /> },
  { key: 'ask', label: 'Ask', icon: <MessageCircleQuestion className="h-4 w-4" /> },
];

export default function MeetingPage({ meetingId, addToast, canShare = false }: MeetingPageProps) {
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
  const setTab = (next: Tab) => setParams((p) => { p.set('tab', next); return p; }, { replace: true });
  const startAt = Number(params.get('t') || 0);
  const [currentTime, setCurrentTime] = useState(0);
  const media = useRef<HTMLVideoElement | null>(null);

  // Jump to ?t= once the media element exists.
  useEffect(() => {
    if (!startAt || !media.current) return;
    const el = media.current;
    const go = () => { el.currentTime = startAt; };
    if (el.readyState >= 1) go(); else el.addEventListener('loadedmetadata', go, { once: true });
  }, [startAt, meeting?.id]);

  const seek = (seconds: number) => {
    if (!media.current) return;
    media.current.currentTime = seconds;
    media.current.play().catch(() => undefined);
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

  const project = projects.find((p) => p.id === meeting.project_id);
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
      <Link to="/meetings" className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-indigo-600 dark:text-neutral-400 dark:hover:text-indigo-400">
        <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" /> {t('All meetings')}
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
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
            <h1 dir="auto" className="group flex items-center gap-2 text-start text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
              <span className="min-w-0 truncate">{meeting.title}</span>
              <button
                onClick={() => { setTitleDraft(meeting.title); setEditingTitle(true); }}
                title={t('Rename meeting')}
                className="icon-btn !p-1 opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </h1>
          )}
          <div className="meeting-meta mt-3 flex flex-wrap items-center gap-2 text-sm text-neutral-600 dark:text-neutral-300">
            <span className="chip bg-neutral-100 dark:bg-neutral-800">
              <CalendarDays className="h-3 w-3" />
              {new Date(meeting.created_at + 'Z').toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}
            </span>
            {meeting.duration ? (
              <span className="chip bg-neutral-100 dark:bg-neutral-800"><Clock className="h-3 w-3" /> {formatTime(meeting.duration)}</span>
            ) : null}
            {canShare && meeting.owner_name && (
              <span className="chip bg-neutral-100 dark:bg-neutral-800" title={t('Created by')}><UserRound className="h-3 w-3" /> {meeting.owner_name}</span>
            )}
            <StatusBadge meeting={meeting} />
            <span className={`chip ${project ? projectChip[project.color] : 'bg-neutral-100 dark:bg-neutral-800'} relative`}>
              <FolderKanban className="h-3 w-3" />
              <select
                value={meeting.project_id ?? ''}
                onChange={(e) => setProject(e.target.value)}
                className="min-w-24 max-w-56 cursor-pointer appearance-none bg-transparent pe-5 font-medium outline-none"
                title={t('Project')}
              >
                <option value="">{t('No project')}</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute end-2 h-3.5 w-3.5 opacity-60" />
            </span>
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
              className="w-24 rounded-full border border-dashed border-neutral-300 bg-transparent px-3 py-1 text-sm outline-none focus:w-40 focus:border-indigo-400 dark:border-neutral-700"
            />
          </div>
          {meeting.context && (
            <p dir="auto" className="mt-2 text-start text-sm text-neutral-500 dark:text-neutral-400">{meeting.context}</p>
          )}
        </div>
        {ready && (
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <button onClick={() => setExportOpen((v) => !v)} className="btn-secondary !py-1.5 text-xs">
                <Download className="h-3.5 w-3.5" /> {t('Export')} <ChevronDown className="h-3 w-3" />
              </button>
              {exportOpen && (
                <div className="absolute end-0 z-20 mt-1 w-56 overflow-hidden rounded-xl border border-neutral-200 bg-white py-1 text-sm shadow-xl dark:border-neutral-800 dark:bg-neutral-900" onMouseLeave={() => setExportOpen(false)}>
                  <button onClick={() => exportAs('docx')} className="block w-full px-3 py-2 text-start hover:bg-neutral-50 dark:hover:bg-neutral-800">{t('Word report (.docx)')}</button>
                  <a href={`/print/${meeting.id}`} target="_blank" rel="noreferrer" onClick={() => setExportOpen(false)} className="flex items-center gap-2 px-3 py-2 hover:bg-neutral-50 dark:hover:bg-neutral-800">
                    <Printer className="h-3.5 w-3.5" /> {t('PDF (print view)')}
                  </a>
                  <button onClick={() => exportAs('md')} className="block w-full px-3 py-2 text-start hover:bg-neutral-50 dark:hover:bg-neutral-800">{t('Full report (.md)')}</button>
                  <button onClick={() => exportAs('txt')} className="block w-full px-3 py-2 text-start hover:bg-neutral-50 dark:hover:bg-neutral-800">{t('Transcript (.txt)')}</button>
                </div>
              )}
            </div>
            {canShare && (
              <button onClick={() => setShareOpen(true)} className="btn-primary !py-1.5 text-xs">
                <Share2 className="h-3.5 w-3.5" /> {t('Share')}
              </button>
            )}
          </div>
        )}
      </header>

      {/* The player stays visible while you read and click through the transcript. */}
      <div className="sticky top-14 z-10 -mx-1 bg-neutral-50/90 px-1 py-1 backdrop-blur lg:top-0 dark:bg-neutral-950/90">
        <PlayerPanel ref={media} meetingId={meeting.id} hasVideo={meeting.has_video} onTimeUpdate={setCurrentTime} />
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
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200">
          <p className="flex items-center gap-2 font-semibold">
            <Loader2 className="h-4 w-4 animate-spin" />
            {meeting.progress_total > 1
              ? t('Transcribing ({done} of {total} parts)', { done: meeting.progress_done, total: meeting.progress_total })
              : t('Transcribing...')}
          </p>
          {meeting.progress_total > 1 && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-indigo-100 dark:bg-indigo-500/20">
              <div className="h-full bg-indigo-600 transition-all dark:bg-indigo-400" style={{ width: `${pct}%` }} />
            </div>
          )}
          <p className="mt-2 text-xs opacity-70">
            {t('You can close this page and come back; transcription continues in the background.')}
          </p>
        </div>
      )}

      {ready && (
        <>
          <nav className="flex gap-1 overflow-x-auto border-b border-neutral-200 dark:border-neutral-800">
            {tabs.map((item) => (
              <button
                key={item.key}
                onClick={() => setTab(item.key)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                  tab === item.key
                    ? 'border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300'
                    : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
                }`}
              >
                {item.icon}
                {t(item.label)}
              </button>
            ))}
          </nav>

          {tab === 'transcript' && (
            <TranscriptPanel
              segments={meeting.segments}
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
              onSeek={seek}
            />
          )}

          {tab === 'requirements' && (
            <RequirementsPanel
              analysis={meeting.analysis}
              loading={analysis.isPending}
              onGenerate={() => analysis.mutate(undefined, { onError: onError(t('Analysis failed')) })}
              onSeek={seek}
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
              onSeek={seek}
            />
          )}
        </>
      )}

      {shareOpen && <ShareModal meetingId={meeting.id} onClose={() => setShareOpen(false)} addToast={addToast} />}
    </div>
  );
}
