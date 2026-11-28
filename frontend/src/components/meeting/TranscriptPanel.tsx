import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Languages, Loader2, Search } from 'lucide-react';
import { Segment } from '../../types';
import { formatTime } from '../../utils/time';

interface TranscriptPanelProps {
  segments: Segment[];
  segmentsEn?: Segment[] | null;
  translateStatus: '' | 'translating' | 'done' | 'failed';
  translateError?: string | null;
  translating: boolean;
  onTranslate: () => void;
  currentTime: number;
  onSeek: (seconds: number) => void;
}

type LangMode = 'ar' | 'en' | 'both';

function highlight(text: string, query: string) {
  if (!query) return text;
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  const out: React.ReactNode[] = [];
  let from = 0;
  let at = lower.indexOf(q);
  while (at !== -1) {
    out.push(text.slice(from, at));
    out.push(<mark key={at} className="rounded bg-yellow-200 px-0.5">{text.slice(at, at + q.length)}</mark>);
    from = at + q.length;
    at = lower.indexOf(q, from);
  }
  out.push(text.slice(from));
  return out;
}

const langLabels: Record<LangMode, string> = { ar: 'العربية', en: 'English', both: 'الاتنين' };

export default function TranscriptPanel({
  segments, segmentsEn, translateStatus, translateError, translating, onTranslate, currentTime, onSeek,
}: TranscriptPanelProps) {
  const [query, setQuery] = useState('');
  const [follow, setFollow] = useState(true);
  const [lang, setLang] = useState<LangMode>('ar');
  const activeRef = useRef<HTMLButtonElement | null>(null);

  const hasEnglish = translateStatus === 'done' && !!segmentsEn?.length;

  const activeIndex = useMemo(() => {
    let found = -1;
    segments.forEach((s, i) => { if (currentTime >= s.start) found = i; });
    return found;
  }, [segments, currentTime]);

  const matchesQuery = (i: number) => {
    if (!query) return true;
    const q = query.toLowerCase();
    return segments[i].text.toLowerCase().includes(q) || (segmentsEn?.[i]?.text || '').toLowerCase().includes(q);
  };

  const matches = query ? segments.filter((_, i) => matchesQuery(i)).length : 0;

  useEffect(() => {
    if (follow && !query) activeRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activeIndex, follow, query]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث في النص"
            className="w-full rounded-lg border border-slate-300 py-2 pe-3 ps-9 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        {query && <span className="text-xs text-slate-500">{matches} نتيجة</span>}

        {hasEnglish ? (
          <div className="flex overflow-hidden rounded-lg border border-slate-300 text-xs">
            {(['ar', 'en', 'both'] as LangMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => setLang(mode)}
                className={`px-3 py-2 ${lang === mode ? 'bg-indigo-600 font-semibold text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
              >
                {langLabels[mode]}
              </button>
            ))}
          </div>
        ) : (
          <button
            onClick={onTranslate}
            disabled={translating || translateStatus === 'translating'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
          >
            {translateStatus === 'translating' || translating
              ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> بيترجم...</>
              : <><Languages className="h-3.5 w-3.5" /> ترجم للإنجليزي</>}
          </button>
        )}
      </div>

      {translateStatus === 'failed' && (
        <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">الترجمة فشلت: {translateError}</p>
      )}

      <div className="max-h-[60vh] overflow-y-auto rounded-xl border border-slate-200 bg-white">
        {segments.map((segment, index) => {
          if (!matchesQuery(index)) return null;
          const active = index === activeIndex;
          const en = segmentsEn?.[index]?.text || '';
          return (
            <button
              key={segment.start}
              ref={active ? activeRef : undefined}
              onClick={() => onSeek(segment.start)}
              className={`flex w-full gap-3 border-b border-slate-100 px-4 py-3 text-start hover:bg-slate-50 ${active ? 'tr-seg-active' : ''}`}
            >
              <span dir="ltr" className="mt-1 h-fit shrink-0 rounded bg-slate-100 px-1.5 text-xs font-semibold text-slate-600">
                {formatTime(segment.start)}
              </span>
              <span className="flex-1">
                {lang !== 'en' && <span className="block text-sm leading-8">{highlight(segment.text, query)}</span>}
                {lang !== 'ar' && hasEnglish && (
                  <span dir="ltr" className={`block text-left text-sm leading-7 ${lang === 'both' ? 'text-slate-500' : ''}`}>
                    {highlight(en, query)}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-slate-400">دوس على أي جملة عشان المشغّل يروح لنفس اللحظة. التوقيت تقريبي (كل {segments.length > 1 ? Math.round(segments[1].start - segments[0].start) : 60} ثانية تقريباً).</p>
    </div>
  );
}
