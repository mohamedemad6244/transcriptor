import PageArtwork from '../../components/ui/PageArtwork';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FolderOpen, FileText, Loader2, Search, Wallet } from 'lucide-react';
import { useProjects, useSearch } from '../../hooks/useApi';
import ProjectBadge from '../../components/ui/ProjectBadge';
import { formatTime } from '../../utils/time';
import { useI18n } from '../../i18n';
import { SearchResult } from '../../types';
import Select from '../../components/ui/Select';

/** Highlight query words in a line (simple, case-insensitive; good enough for display). */
function highlight(text: string, query: string) {
  const words = query.trim().split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return text;
  const pattern = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  // split() with one capture group puts the matches at the odd positions
  return text.split(pattern).map((part, i) =>
    i % 2 === 1
      ? <mark key={i} className="rounded bg-yellow-200 px-0.5 dark:bg-yellow-500/40">{part}</mark>
      : <React.Fragment key={i}>{part}</React.Fragment>,
  );
}

export default function SearchPage() {
  const { t, locale } = useI18n();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const project = params.get('project') ? Number(params.get('project')) : null;
  const [draft, setDraft] = useState(q);
  const { data: projects = [] } = useProjects();
  const { data: results = [], isFetching } = useSearch(q, project);

  // Search as you type, a moment after the last key.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (draft !== q) setParams((p) => { if (draft) p.set('q', draft); else p.delete('q'); return p; }, { replace: true });
    }, 300);
    return () => clearTimeout(timer);
  }, [draft]);

  const grouped = useMemo(() => {
    const map = new Map<string, SearchResult[]>();
    for (const r of results) map.set(r.meeting_id, [...(map.get(r.meeting_id) || []), r]);
    return [...map.values()];
  }, [results]);

  return (
    <div className="w-full">
      <div className="search-hero mb-5 rounded-2xl p-[clamp(20px,4vw,50px)]">
        <PageArtwork variant="search" />
        <p className="workspace-kicker mb-2 flex items-center gap-2 text-blue-200"><Search size={15} />{t('Workspace search')}</p>
        <h1 className="page-title !text-white">
          {t('Search every meeting')}
        </h1>
        <p className="mt-2 text-[15px] leading-6 text-slate-300">
          {t('Find the exact moment something was said, in any meeting. Click a result to open the meeting and play it from that second.')}
        </p>
        <div className="mt-[22px] flex flex-wrap gap-3">
          <div className="relative min-w-0 basis-full sm:flex-1">
            <Search className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-slate-500" />
            <input
              autoFocus
              value={draft}
              dir="auto"
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t('e.g. invoice, الأسعار, Odoo')}
              aria-label={t('Search every meeting')}
              className="w-full rounded-[9px] border border-slate-200 bg-white py-2 pe-3 ps-10 text-[15px] text-slate-900 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-blue-400"
            />
          </div>
          {projects.length > 0 && (
            <Select
              value={project ? String(project) : ''}
              onChange={(v) => setParams((p) => { if (v) p.set('project', v); else p.delete('project'); return p; }, { replace: true })}
              triggerClassName="h-full min-h-10 rounded-[9px] border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-100"
              options={[{ value: '', label: t('All projects') }, ...projects.map((p) => ({ value: String(p.id), label: p.name }))]}
            />
          )}
        </div>
      </div>

      {q.trim().length < 2 ? (
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { title: t('Order documentation'), example: 'eBay', icon: FileText, color: 'accent-tile' },
            { title: t('Invoice review'), example: 'VAT', icon: Wallet, color: 'section-icon bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
            { title: t('Warehouse pilot'), example: 'warehouse', icon: FolderOpen, color: 'section-icon bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' },
          ].map(({ title, example, icon: Icon, color }) => (
            <button key={example} onClick={() => setDraft(example)}
              className="card p-[22px] text-start transition hover:border-blue-400">
              <span className={color}><Icon size={18} /></span>
              <h2 className="mt-4 text-[19px] font-bold tracking-tight">{title}</h2>
              <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 group-hover:bg-blue-100 dark:bg-blue-500/10 dark:text-blue-300">
                <Search className="h-3.5 w-3.5" /> {t('Try')} “{example}”
              </span>
            </button>
          ))}
        </div>
      ) : isFetching && results.length === 0 ? (
        <div className="flex justify-center py-10 text-neutral-400"><Loader2 className="h-5 w-5 animate-spin" /></div>
      ) : results.length === 0 ? (
        <p className="py-10 text-center text-sm text-neutral-400">{t('Nothing found for "{q}".', { q })}</p>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-neutral-500">{t('{n} lines in {m} meetings', { n: results.length, m: grouped.length })}</p>
          {grouped.map((hits) => (
            <section key={hits[0].meeting_id} className="card overflow-hidden">
              <Link to={`/meetings/${hits[0].meeting_id}`} className="flex items-center gap-2 border-b border-neutral-100 px-4 py-2.5 hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-800/40">
                <FileText className="h-4 w-4 text-blue-500" />
                <span dir="auto" className="min-w-0 flex-1 truncate text-start text-sm font-medium">{hits[0].meeting_title}</span>
                <ProjectBadge project={projects.find((p) => p.id === hits[0].project_id)} />
                {hits[0].meeting_date && (
                  <span className="text-xs text-neutral-400">{new Date(hits[0].meeting_date + 'Z').toLocaleDateString(locale, { month: 'short', day: 'numeric' })}</span>
                )}
              </Link>
              <ul className="divide-y divide-neutral-50 dark:divide-neutral-800/60">
                {hits.map((hit) => (
                  <li key={hit.index}>
                    <Link to={`/meetings/${hit.meeting_id}?tab=transcript&t=${Math.floor(hit.start)}`} className="flex items-start gap-3 px-4 py-2.5 hover:bg-blue-50/40 dark:hover:bg-blue-500/5">
                      <span dir="ltr" className="mt-1 shrink-0 rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                        {formatTime(hit.start)}
                      </span>
                      <span dir="auto" className="tr-text min-w-0 flex-1 text-start text-neutral-800 dark:text-neutral-200">{highlight(hit.text, q)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
