import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AudioLines, Clock, FileAudio, FileVideo, LayoutGrid, List, ListTodo, Plus, Search, Trash2, UserRound } from 'lucide-react';
import { useDeleteMeeting, useMeetings, useProjects } from '../../hooks/useApi';
import ProjectBadge from '../../components/ui/ProjectBadge';
import EmptyState from '../../components/ui/EmptyState';
import StatusBadge from '../../components/meeting/StatusBadge';
import NewMeetingModal from '../../components/meeting/NewMeetingModal';
import { formatTime } from '../../utils/time';
import { useI18n } from '../../i18n';
import type { AddToast } from '../../App';
import { MeetingListItem } from '../../types';

interface MeetingsPageProps {
  onOpen: (id: string) => void;
  addToast: AddToast;
  /** Admins and managers see every meeting, so show who created it. */
  showOwner?: boolean;
}

type StatusFilter = 'all' | 'ready' | 'working' | 'failed';
type Sort = 'newest' | 'oldest' | 'longest' | 'title';
const PAGE_SIZE = 24;

function matchesStatus(m: MeetingListItem, filter: StatusFilter) {
  if (filter === 'ready') return m.status === 'transcribed';
  if (filter === 'failed') return m.status === 'failed';
  if (filter === 'working') return m.status === 'uploaded' || m.status === 'transcribing';
  return true;
}

function ListSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="card h-36 animate-pulse p-4">
          <div className="h-3.5 w-1/2 rounded bg-neutral-100 dark:bg-neutral-800" />
          <div className="mt-3 h-3 w-1/3 rounded bg-neutral-100 dark:bg-neutral-800" />
          <div className="mt-6 h-3 w-5/6 rounded bg-neutral-100 dark:bg-neutral-800" />
        </div>
      ))}
    </div>
  );
}

export default function MeetingsPage({ onOpen, addToast, showOwner = false }: MeetingsPageProps) {
  const { t, locale } = useI18n();
  const { data: meetings = [], isLoading } = useMeetings();
  const remove = useDeleteMeeting();
  const { data: projects = [] } = useProjects();
  const [newOpen, setNewOpen] = useState(false);

  // Filters live in the URL so a refresh or a shared link keeps them.
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const status = (params.get('status') as StatusFilter) || 'all';
  const sort = (params.get('sort') as Sort) || 'newest';
  const view = params.get('view') === 'list' ? 'list' : 'grid';
  const page = Math.max(1, Number(params.get('page') || 1));
  const projectFilter = params.get('project') || '';
  const setParam = (key: string, value: string, defaultValue: string) =>
    setParams((p) => {
      if (value === defaultValue) p.delete(key); else p.set(key, value);
      if (key !== 'page') p.delete('page');
      return p;
    }, { replace: true });

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    const list = meetings.filter((m) =>
      matchesStatus(m, status)
      && (!projectFilter || (projectFilter === 'none' ? !m.project_id : String(m.project_id) === projectFilter))
      && (!query || m.title.toLowerCase().includes(query) || (m.summary_excerpt || '').toLowerCase().includes(query)));
    const sorted = [...list];
    if (sort === 'oldest') sorted.reverse();
    if (sort === 'longest') sorted.sort((a, b) => (b.duration || 0) - (a.duration || 0));
    if (sort === 'title') sorted.sort((a, b) => a.title.localeCompare(b.title, locale));
    return sorted;
  }, [meetings, q, status, sort, locale, projectFilter]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const shown = filtered.slice((Math.min(page, pages) - 1) * PAGE_SIZE, Math.min(page, pages) * PAGE_SIZE);
  const counts = {
    all: meetings.length,
    ready: meetings.filter((m) => matchesStatus(m, 'ready')).length,
    working: meetings.filter((m) => matchesStatus(m, 'working')).length,
    failed: meetings.filter((m) => matchesStatus(m, 'failed')).length,
  };

  const handleDelete = (meeting: MeetingListItem) => {
    if (confirm(t('Delete "{title}" permanently, with its file and transcript?', { title: meeting.title }))) {
      remove.mutate(meeting.id, { onSuccess: () => addToast('info', t('Deleted'), meeting.title) });
    }
  };

  const dateOf = (m: MeetingListItem) =>
    new Date(m.created_at + 'Z').toLocaleString(locale, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

  const icon = (m: MeetingListItem) => (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
      {m.has_video ? <FileVideo className="h-4 w-4" /> : <FileAudio className="h-4 w-4" />}
    </span>
  );

  const deleteButton = (m: MeetingListItem) => (
    <button
      onClick={(e) => { e.stopPropagation(); handleDelete(m); }}
      title={t('Delete meeting')}
      className="icon-btn opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100 hover:text-red-600 dark:hover:text-red-400"
    >
      <Trash2 className="h-4 w-4" />
    </button>
  );

  return (
    <div>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-neutral-900 dark:text-neutral-100">{t('Meetings')}</h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            {t('Upload or record a meeting to transcribe, summarize, and assign its action items.')}
          </p>
        </div>
        <button onClick={() => setNewOpen(true)} className="btn-primary">
          <Plus className="h-4 w-4" /> {t('New meeting')}
        </button>
      </header>

      {/* Toolbar */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-neutral-400" />
          <input
            value={q}
            onChange={(e) => setParam('q', e.target.value, '')}
            placeholder={t('Search meetings by title or summary')}
            className="input !ps-9"
            dir="auto"
          />
        </div>
        <div className="flex overflow-hidden rounded-lg border border-neutral-300 text-xs dark:border-neutral-700">
          {(['all', 'ready', 'working', 'failed'] as StatusFilter[]).map((key) => (
            <button
              key={key}
              onClick={() => setParam('status', key, 'all')}
              className={`px-3 py-2 ${status === key
                ? 'bg-indigo-600 font-semibold text-white'
                : 'bg-white text-neutral-600 hover:bg-neutral-50 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800'}`}
            >
              {t({ all: 'All', ready: 'Ready', working: 'In progress', failed: 'Failed' }[key])} <span className="opacity-60">{counts[key]}</span>
            </button>
          ))}
        </div>
        {projects.length > 0 && (
          <select value={projectFilter} onChange={(e) => setParam('project', e.target.value, '')} className="input !w-auto !py-2 text-xs">
            <option value="">{t('All projects')}</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            <option value="none">{t('No project')}</option>
          </select>
        )}
        <select value={sort} onChange={(e) => setParam('sort', e.target.value, 'newest')} className="input !w-auto !py-2 text-xs">
          <option value="newest">{t('Newest first')}</option>
          <option value="oldest">{t('Oldest first')}</option>
          <option value="longest">{t('Longest first')}</option>
          <option value="title">{t('Title A-Z')}</option>
        </select>
        <div className="flex overflow-hidden rounded-lg border border-neutral-300 dark:border-neutral-700">
          <button onClick={() => setParam('view', 'grid', 'grid')} title={t('Cards')} className={`p-2 ${view === 'grid' ? 'bg-neutral-100 dark:bg-neutral-800' : 'bg-white dark:bg-neutral-900'}`}>
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button onClick={() => setParam('view', 'list', 'grid')} title={t('List')} className={`p-2 ${view === 'list' ? 'bg-neutral-100 dark:bg-neutral-800' : 'bg-white dark:bg-neutral-900'}`}>
            <List className="h-4 w-4" />
          </button>
        </div>
      </div>

      {isLoading && <ListSkeleton />}
      {!isLoading && meetings.length === 0 && (
        <EmptyState
          icon={<AudioLines className="h-5 w-5" />}
          title={t('No meetings yet')}
          description={t('Upload a recording or record a meeting to get your first transcript, summary and action items.')}
          action={<button onClick={() => setNewOpen(true)} className="btn-primary mt-4"><Plus className="h-4 w-4" /> {t('New meeting')}</button>}
        />
      )}
      {!isLoading && meetings.length > 0 && filtered.length === 0 && (
        <p className="py-12 text-center text-sm text-neutral-400">{t('No meetings match these filters.')}</p>
      )}

      {view === 'grid' ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {shown.map((m) => (
            <div
              key={m.id}
              role="button"
              tabIndex={0}
              onClick={() => onOpen(m.id)}
              onKeyDown={(e) => { if (e.key === 'Enter') onOpen(m.id); }}
              className="card group flex cursor-pointer flex-col p-4 transition-all hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="flex items-start gap-3">
                {icon(m)}
                <div className="min-w-0 flex-1">
                  <p dir="auto" className="truncate text-start text-sm font-medium text-neutral-900 dark:text-neutral-100">{m.title}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-neutral-400">
                    <span>{dateOf(m)}</span>
                    {m.duration ? <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {formatTime(m.duration)}</span> : null}
                    {showOwner && m.owner_name && <span className="inline-flex items-center gap-1"><UserRound className="h-3 w-3" /> {m.owner_name}</span>}
                  </p>
                </div>
                {deleteButton(m)}
              </div>
              {(m.project_id || (m.tags || []).length > 0) && (
                <div className="mt-2 flex flex-wrap gap-1">
                  <ProjectBadge project={projects.find((p) => p.id === m.project_id)} />
                  {(m.tags || []).slice(0, 3).map((tag) => (
                    <span key={tag} dir="auto" className="chip bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">#{tag}</span>
                  ))}
                </div>
              )}
              <p dir="auto" className="mt-3 line-clamp-2 min-h-10 text-start text-xs leading-5 text-neutral-500 dark:text-neutral-400">
                {m.summary_excerpt || (m.status === 'transcribed' ? t('No summary yet') : '')}
              </p>
              <div className="mt-3 flex items-center justify-between gap-2">
                <StatusBadge meeting={m} withBar />
                {!!m.action_items && (
                  <span className="chip bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                    <ListTodo className="h-3 w-3" /> {m.open_action_items}/{m.action_items}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <ul className="card divide-y divide-neutral-100 dark:divide-neutral-800">
          {shown.map((m) => (
            <li key={m.id} className="group flex items-center gap-3 px-4 py-3 hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
              <button onClick={() => onOpen(m.id)} className="flex min-w-0 flex-1 items-center gap-3 text-start">
                {icon(m)}
                <span className="min-w-0 flex-1">
                  <span dir="auto" className="block truncate text-start text-sm font-medium text-neutral-900 dark:text-neutral-100">{m.title}</span>
                  <span className="mt-0.5 block text-xs text-neutral-400">
                    {dateOf(m)}{m.duration ? ` · ${formatTime(m.duration)}` : ''}{showOwner && m.owner_name ? ` · ${m.owner_name}` : ''}
                  </span>
                </span>
                {!!m.action_items && (
                  <span className="chip hidden bg-neutral-100 text-neutral-600 sm:inline-flex dark:bg-neutral-800 dark:text-neutral-300">
                    <ListTodo className="h-3 w-3" /> {m.open_action_items}/{m.action_items}
                  </span>
                )}
                <StatusBadge meeting={m} />
              </button>
              {deleteButton(m)}
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <div className="mt-5 flex items-center justify-center gap-2 text-sm">
          <button disabled={page <= 1} onClick={() => setParam('page', String(page - 1), '1')} className="btn-secondary !py-1.5 text-xs">{t('Previous')}</button>
          <span className="text-neutral-500">{t('Page {page} of {pages}', { page: Math.min(page, pages), pages })}</span>
          <button disabled={page >= pages} onClick={() => setParam('page', String(page + 1), '1')} className="btn-secondary !py-1.5 text-xs">{t('Next')}</button>
        </div>
      )}

      {newOpen && (
        <NewMeetingModal
          defaultProjectId={projectFilter && projectFilter !== 'none' ? Number(projectFilter) : null}
          onClose={() => setNewOpen(false)}
          onCreated={(id) => { setNewOpen(false); onOpen(id); }}
          addToast={addToast}
        />
      )}
    </div>
  );
}
