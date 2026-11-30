import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Languages, Loader2, Pencil, Search, Users } from 'lucide-react';
import { Segment } from '../../types';
import { formatTime } from '../../utils/time';
import { useI18n } from '../../i18n';

interface TranscriptPanelProps {
  segments: Segment[];
  segmentsEn?: Segment[] | null;
  translateStatus: '' | 'translating' | 'done' | 'failed';
  translateError?: string | null;
  translating: boolean;
  onTranslate: () => void;
  renaming: boolean;
  onRenameSpeakers: (renames: Record<string, string>) => void;
  currentTime: number;
  onSeek: (seconds: number) => void;
}

type LangMode = 'original' | 'en' | 'both';

function highlight(text: string, query: string) {
  if (!query) return text;
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  const out: React.ReactNode[] = [];
  let from = 0;
  let at = lower.indexOf(q);
  while (at !== -1) {
    out.push(text.slice(from, at));
    out.push(<mark key={at} className="rounded bg-yellow-200 px-0.5 dark:bg-yellow-500/40">{text.slice(at, at + q.length)}</mark>);
    from = at + q.length;
    at = lower.indexOf(q, from);
  }
  out.push(text.slice(from));
  return out;
}

const langLabels: Record<LangMode, string> = { original: 'Original', en: 'English', both: 'Both' };

const ARABIC_LETTER = /[؀-ۿ]/g;
const LATIN_LETTER = /[A-Za-z]/g;

/** Mostly-Arabic text (English terms inside are fine) reads right to left. */
function isRtl(text: string): boolean {
  const arabic = (text.match(ARABIC_LETTER) || []).length;
  const latin = (text.match(LATIN_LETTER) || []).length;
  return arabic > 0 && arabic >= latin;
}

/**
 * A segment can be a whole minute of speech. Show it as one sentence per line so it
 * can be read; the time stays on the segment because the API gives no per-sentence times.
 */
function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?؟])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function TranscriptPanel({
  segments, segmentsEn, translateStatus, translateError, translating, onTranslate,
  renaming, onRenameSpeakers, currentTime, onSeek,
}: TranscriptPanelProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [follow, setFollow] = useState(true);
  const [lang, setLang] = useState<LangMode>('original');
  const [editingSpeaker, setEditingSpeaker] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const activeRef = useRef<HTMLButtonElement | null>(null);

  const hasEnglish = translateStatus === 'done' && !!segmentsEn?.length;

  const speakers = useMemo(() => {
    const order: string[] = [];
    for (const s of segments) {
      if (s.speaker && !order.includes(s.speaker)) order.push(s.speaker);
    }
    return order;
  }, [segments]);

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

  const commitRename = () => {
    if (editingSpeaker && draftName.trim() && draftName.trim() !== editingSpeaker) {
      onRenameSpeakers({ [editingSpeaker]: draftName.trim() });
    }
    setEditingSpeaker(null);
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-neutral-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('Search the transcript')}
            className="input !ps-9"
          />
        </div>
        {query && <span className="text-xs text-neutral-500 dark:text-neutral-400">{t(matches === 1 ? '{n} result' : '{n} results', { n: matches })}</span>}

        {hasEnglish ? (
          <div className="flex overflow-hidden rounded-lg border border-neutral-300 text-xs dark:border-neutral-700">
            {(['original', 'en', 'both'] as LangMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => setLang(mode)}
                className={`px-3 py-2 ${
                  lang === mode
                    ? 'bg-indigo-600 font-semibold text-white'
                    : 'bg-white text-neutral-600 hover:bg-neutral-50 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800'
                }`}
              >
                {t(langLabels[mode])}
              </button>
            ))}
          </div>
        ) : (
          <button
            onClick={onTranslate}
            disabled={translating || translateStatus === 'translating'}
            className="btn border border-indigo-300 bg-indigo-50 !py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
          >
            {translating || translateStatus === 'translating' ? (
              <><Loader2 className="h-3.5 w-3.5 animate-spin" /> {t('Translating...')}</>
            ) : (
              <><Languages className="h-3.5 w-3.5" /> {t('Translate to English')}</>
            )}
          </button>
        )}
      </div>

      {translateStatus === 'failed' && (
        <p className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          {t('Translation failed:')} {translateError}
        </p>
      )}

      {speakers.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 text-neutral-400">
            <Users className="h-3.5 w-3.5" /> {t('Speakers:')}
          </span>
          {speakers.map((speaker) =>
            editingSpeaker === speaker ? (
              <span key={speaker} className="inline-flex items-center gap-1">
                <input
                  autoFocus
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename();
                    if (e.key === 'Escape') setEditingSpeaker(null);
                  }}
                  onBlur={commitRename}
                  className="w-32 rounded-lg border border-indigo-400 px-2 py-1 text-xs outline-none dark:bg-neutral-900"
                  placeholder={t('Speaker name')}
                />
              </span>
            ) : (
              <button
                key={speaker}
                onClick={() => { setEditingSpeaker(speaker); setDraftName(speaker); }}
                disabled={renaming}
                title={t('Rename speaker')}
                className="chip bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
              >
                {speaker} <Pencil className="h-3 w-3 opacity-50" />
              </button>
            ),
          )}
        </div>
      )}

      <div className="card max-h-[60vh] divide-y divide-neutral-100 overflow-y-auto dark:divide-neutral-800">
        {segments.map((segment, index) => {
          if (!matchesQuery(index)) return null;
          const active = index === activeIndex;
          const en = segmentsEn?.[index]?.text || '';
          const showSpeaker = segment.speaker && (index === 0 || segments[index - 1].speaker !== segment.speaker);
          // Row direction follows the text that is shown first, so the time sits at its start.
          const rtl = lang !== 'en' && isRtl(segment.text);
          return (
            <button
              key={segment.start}
              dir={rtl ? 'rtl' : 'ltr'}
              ref={active ? activeRef : undefined}
              onClick={() => onSeek(segment.start)}
              className={`block w-full px-4 py-3 text-start transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800/60 ${active ? 'tr-seg-active' : ''}`}
            >
              <span className="flex items-start gap-3">
                <span dir="ltr" className="mt-1 h-fit shrink-0 rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                  {formatTime(segment.start)}
                </span>
                <span className="min-w-0 flex-1">
                  {showSpeaker && (
                    <span className="mb-0.5 block text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      {segment.speaker}
                    </span>
                  )}
                  {lang !== 'en' && (
                    <span className="block space-y-1 text-neutral-800 dark:text-neutral-200">
                      {splitSentences(segment.text).map((sentence, i) => (
                        // dir="auto" per sentence keeps English terms and punctuation in the right place
                        <span key={i} dir="auto" className="tr-text block text-start">
                          {highlight(sentence, query)}
                        </span>
                      ))}
                    </span>
                  )}
                  {lang !== 'original' && hasEnglish && (
                    <span
                      dir="ltr"
                      className={`block text-left text-sm leading-7 ${
                        lang === 'both'
                          ? 'mt-2 border-t border-dashed border-neutral-200 pt-2 text-neutral-500 dark:border-neutral-700 dark:text-neutral-400'
                          : 'text-neutral-800 dark:text-neutral-200'
                      }`}
                    >
                      {highlight(en, query)}
                    </span>
                  )}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-neutral-400 dark:text-neutral-500">
        {speakers.length > 0
          ? t('Click any line to jump the player to that moment. Click a speaker name above to rename them everywhere, including the summary and tasks.')
          : t('Click any line to jump the player to that moment.')}
      </p>
    </div>
  );
}
