import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FileText, Loader2, Search } from 'lucide-react';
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
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 rounded-3xl bg-slate-900 p-8 text-white shadow-xl shadow-slate-900/10">
        <h1 className="flex items-center gap-3 text-2xl font-bold">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15"><Search className="h-5 w-5" /></span>
          {t('Search every meeting')}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
          {t('Find the exact moment something was said, in any meeting. Click a result to open the meeting and play it from that second.')}
        </p>
        <div className="mt-5 flex flex-wrap gap-2 rounded-2xl bg-white p-1.5 shadow-lg">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute start-3 top-3.5 h-5 w-5 text-neutral-400" />
            <input
              autoFocus
              value={draft}
              dir="auto"
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t('e.g. invoice, الأسعار, Odoo')}
              className="w-full rounded-xl bg-transparent py-3 pe-3 ps-11 text-base text-neutral-900 outline-none placeholder:text-neutral-400"
            />
          </div>
          {projects.length > 0 && (
            <Select
              value={project ? String(project) : ''}
              onChange={(v) => setParams((p) => { if (v) p.set('project', v); else p.delete('project'); return p; }, { replace: true })}
              triggerClassName="h-full rounded-xl bg-neutral-100 px-4 text-sm font-medium text-neutral-700 hover:bg-neutral-200"
              options={[{ value: '', label: t('All projects') }, ...projects.map((p) => ({ value: String(p.id), label: p.name }))]}
            />
          )}
        </div>
      </div>

      {q.trim().length < 2 ? (
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { title: t('When did we agree on it?'), body: t('Search a feature, a price or a date and jump to the second it was mentioned.'), example: 'invoice' },
            { title: t('Who asked for it?'), body: t('Find which client or teammate raised a request, across all meetings.'), example: 'Odoo' },
            { title: t('Arabic spelling does not matter'), body: t('أ/ا, ى/ي, ة/ه and diacritics are matched, so any spelling finds it.'), example: 'الاسعار' },
          ].map((c) => (
            <button key={c.title} onClick={() => setDraft(c.example)}
              className="card group !rounded-2xl p-5 text-start shadow-sm transition hover:-translate-y-1 hover:border-blue-300 hover:shadow-lg">
              <p className="text-base font-semibold text-neutral-900 dark:text-neutral-100">{c.title}</p>
              <p className="mt-1.5 text-sm leading-6 text-neutral-500 dark:text-neutral-400">{c.body}</p>
              <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 group-hover:bg-blue-100 dark:bg-blue-500/10 dark:text-blue-300">
                <Search className="h-3.5 w-3.5" /> {t('Try')} “{c.example}”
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
