import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FileText, Loader2, Search } from 'lucide-react';
import { useProjects, useSearch } from '../../hooks/useApi';
import ProjectBadge from '../../components/ui/ProjectBadge';
import { formatTime } from '../../utils/time';
import { useI18n } from '../../i18n';
import { SearchResult } from '../../types';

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
    <div className="max-w-5xl">
      <h1 className="mb-1 flex items-center gap-2 text-xl font-semibold text-neutral-900 dark:text-neutral-100">
        <Search className="h-5 w-5 text-indigo-600 dark:text-indigo-400" /> {t('Search')}
      </h1>
      <p className="mb-5 text-sm text-neutral-500 dark:text-neutral-400">
        {t('Find any word said in any meeting. Spelling variants (أ/ا, ى/ي, diacritics) are matched too.')}
      </p>

      <div className="mb-5 flex flex-wrap gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-neutral-400" />
          <input
            autoFocus
            value={draft}
            dir="auto"
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t('e.g. invoice, الأسعار, Odoo')}
            className="input !py-2.5 !ps-9 text-base"
          />
        </div>
        {projects.length > 0 && (
          <select
            value={project ?? ''}
            onChange={(e) => setParams((p) => { if (e.target.value) p.set('project', e.target.value); else p.delete('project'); return p; }, { replace: true })}
            className="input !w-auto"
          >
            <option value="">{t('All projects')}</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
      </div>

      {q.trim().length < 2 ? (
        <p className="py-10 text-center text-sm text-neutral-400">{t('Type at least 2 letters.')}</p>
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
                <FileText className="h-4 w-4 text-indigo-500" />
                <span dir="auto" className="min-w-0 flex-1 truncate text-start text-sm font-medium">{hits[0].meeting_title}</span>
                <ProjectBadge project={projects.find((p) => p.id === hits[0].project_id)} />
                {hits[0].meeting_date && (
                  <span className="text-xs text-neutral-400">{new Date(hits[0].meeting_date + 'Z').toLocaleDateString(locale, { month: 'short', day: 'numeric' })}</span>
                )}
              </Link>
              <ul className="divide-y divide-neutral-50 dark:divide-neutral-800/60">
                {hits.map((hit) => (
                  <li key={hit.index}>
                    <Link to={`/meetings/${hit.meeting_id}?tab=transcript&t=${Math.floor(hit.start)}`} className="flex items-start gap-3 px-4 py-2.5 hover:bg-indigo-50/40 dark:hover:bg-indigo-500/5">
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
