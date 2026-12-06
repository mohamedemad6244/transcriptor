import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookPlus, Check, Eye, EyeOff, Languages, Loader2, ListMusic, Pencil, Search, Users, X } from 'lucide-react';
import { Segment } from '../../types';
import { formatTime } from '../../utils/time';
import { useI18n } from '../../i18n';
import { splitSentences } from '../../utils/text';

interface TranscriptPanelProps {
  segments: Segment[];
  cues: { seconds: number; label: string }[];
  segmentsEn?: Segment[] | null;
  translateStatus: '' | 'translating' | 'done' | 'failed';
  translateError?: string | null;
  translating: boolean;
  onTranslate: () => void;
  renaming: boolean;
  onRenameSpeakers: (renames: Record<string, string>) => void;
  currentTime: number;
  onSeek: (seconds: number) => void;
  /** Save a hand-corrected line. */
  onEditSegment?: (index: number, text: string, done: () => void) => void;
  savingSegment?: boolean;
  /** Teach the glossary a term (usually a word just corrected). */
  onAddTerm?: (term: string) => void;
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

export default function TranscriptPanel({
  segments, cues, segmentsEn, translateStatus, translateError, translating, onTranslate,
  renaming, onRenameSpeakers, currentTime, onSeek, onEditSegment, savingSegment, onAddTerm,
}: TranscriptPanelProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [follow, setFollow] = useState(true);
  const [lang, setLang] = useState<LangMode>(segmentsEn?.length && translateStatus === 'done' ? 'both' : 'original');
  const [editingSpeaker, setEditingSpeaker] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const activeRef = useRef<HTMLDivElement | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [showRaw, setShowRaw] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLTextAreaElement | null>(null);
  const changedCount = segments.filter((s) => !!s.raw && s.raw !== s.text).length;

  const startEdit = (index: number) => {
    if (!onEditSegment) return;
    setEditingIndex(index);
    setDraft(segments[index].text);
    setFollow(false);
    setTimeout(() => editor.current?.focus(), 0);
  };
  const saveEdit = () => {
    if (editingIndex === null || !onEditSegment) return;
    if (draft.trim() === segments[editingIndex].text) { setEditingIndex(null); return; }
    onEditSegment(editingIndex, draft.trim(), () => setEditingIndex(null));
  };
  const addSelectionToGlossary = () => {
    const el = editor.current;
    if (!el || !onAddTerm) return;
    const selected = el.value.slice(el.selectionStart, el.selectionEnd).trim();
    if (selected) onAddTerm(selected);
  };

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
    const row = activeRef.current, box = list.current;
    if (!follow || query || editingIndex !== null || !row || !box) return;
    const offset = row.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (offset < 0 || offset + row.clientHeight > box.clientHeight) box.scrollTop += offset;
  }, [activeIndex, follow, query, editingIndex]);

  const commitRename = () => {
    if (editingSpeaker && draftName.trim() && draftName.trim() !== editingSpeaker) {
      onRenameSpeakers({ [editingSpeaker]: draftName.trim() });
    }
    setEditingSpeaker(null);
  };

  const outline = useMemo(() => {
    if (cues.length) return cues;
    // Older meetings may have no time-coded analysis. Use actual excerpts as landmarks.
    const count = Math.min(6, segments.length);
    return Array.from({ length: count }, (_, i) => {
      const row = segments[Math.round(i * (segments.length - 1) / Math.max(count - 1, 1))];
      return { seconds: row.start, label: row.text };
    });
  }, [segments, cues]);
  const activeCue = outline.reduce((last, cue, i) => currentTime >= cue.seconds ? i : last, -1);

  return (
    <div className="grid items-start gap-4 min-[991px]:grid-cols-[minmax(0,1fr)_minmax(14rem,27%)]">
      <section className="card min-w-0 overflow-hidden">
        <header className="flex items-center justify-between gap-3 border-b border-neutral-200 px-5 py-4 dark:border-neutral-700">
          <h2 className="panel-heading">{t('Transcript')}</h2>
          <span className="workspace-kicker text-neutral-500 dark:text-neutral-400">{t('{n} segments', { n: segments.length })}</span>
        </header>
        <div className="p-4 flex flex-wrap items-center gap-3">
          <div className="relative min-w-0 basis-full sm:min-w-44 sm:flex-1">
            <Search className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-neutral-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={t('Search the transcript')}
              placeholder={t('Search the transcript')}
              className="input !rounded-xl !py-2.5 !ps-9 shadow-sm"
            />
          </div>
          {changedCount > 0 && (
            <button
              onClick={() => setShowRaw((v) => !v)}
              title={t('Show what the model wrote before cleanup and corrections')}
              className="btn-secondary"
            >
              {showRaw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showRaw ? t('Hide original') : t('Show original ({n})', { n: changedCount })}
            </button>
          )}
          {query && <span className="text-xs text-neutral-500 dark:text-neutral-400">{t(matches === 1 ? '{n} result' : '{n} results', { n: matches })}</span>}

          {hasEnglish ? (
            <div className="segmented-control">
              {(['original', 'en', 'both'] as LangMode[]).map((mode) => (
                <button
                  key={mode}
                  aria-pressed={lang === mode}
                  onClick={() => setLang(mode)}
                >
                  {t(langLabels[mode])}
                </button>
              ))}
            </div>
          ) : (
            <button
              onClick={onTranslate}
              disabled={translating || translateStatus === 'translating'}
              className="btn border border-blue-300 bg-blue-50 text-sm font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-500/40 dark:bg-blue-500/10 dark:text-blue-300 dark:hover:bg-blue-500/20"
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

        <div ref={list} className="max-h-[65vh] min-h-48 divide-y divide-neutral-100 overflow-y-auto border-t border-neutral-200 dark:divide-neutral-800 dark:border-neutral-700">
          {query && matches === 0 && <p className="p-5 text-sm text-neutral-500">{t('No matching transcript lines.')}</p>}
          {segments.map((segment, index) => {
            if (!matchesQuery(index)) return null;
            const active = index === activeIndex;
            const en = segmentsEn?.[index]?.text || '';
            const editing = editingIndex === index;
            const changed = !!segment.raw && segment.raw !== segment.text;
            return (
              <div
                key={`${segment.start}-${index}`}
                ref={active ? activeRef : undefined}
                role={editing ? undefined : 'button'}
                tabIndex={editing ? undefined : 0}
                onClick={() => { if (!editing) onSeek(segment.start); }}
                onDoubleClick={() => { if (!editing) startEdit(index); }}
                onKeyDown={(e) => { if (!editing && e.key === 'Enter') onSeek(segment.start); }}
                className={`group block w-full px-5 py-4 text-start transition-colors ${editing ? 'bg-amber-50/60 dark:bg-amber-500/5' : 'cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-800/60'} ${active && !editing ? 'tr-seg-active' : ''}`}
              >
                <span className="flex items-start gap-4">
                  <span dir="ltr" className="mt-1.5 h-fit shrink-0 rounded-md bg-blue-50 px-2 py-0.5 font-mono text-xs font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                    {formatTime(segment.start)}
                  </span>
                  <span className="min-w-0 flex-1">
                    {segment.speaker && (
                      <span className="mb-0.5 block text-xs font-semibold text-blue-600 dark:text-blue-400">
                        {segment.speaker}
                      </span>
                    )}
                    {editing ? (
                      <span className="block" onClick={(e) => e.stopPropagation()}>
                        <textarea
                          ref={editor}
                          value={draft}
                          dir="auto"
                          rows={Math.min(8, Math.max(2, Math.ceil(draft.length / 70)))}
                          onChange={(e) => setDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') setEditingIndex(null);
                            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) saveEdit();
                          }}
                          className="input tr-text !leading-8"
                        />
                        <span className="mt-2 flex flex-wrap items-center gap-2">
                          <button onClick={saveEdit} disabled={savingSegment || !draft.trim()} className="btn-primary !py-1 text-xs">
                            {savingSegment ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} {t('Save')}
                          </button>
                          <button onClick={() => setEditingIndex(null)} className="btn-secondary !py-1 text-xs">
                            <X className="h-3.5 w-3.5" /> {t('Cancel')}
                          </button>
                          {onAddTerm && (
                            <button onClick={addSelectionToGlossary} title={t('Select a word in the box, then add it')} className="btn-secondary !py-1 text-xs">
                              <BookPlus className="h-3.5 w-3.5" /> {t('Add selected word to glossary')}
                            </button>
                          )}
                          <span className="text-[11px] text-neutral-400">{t('Ctrl+Enter to save, Esc to cancel')}</span>
                        </span>
                      </span>
                    ) : (
                      <>
                        {lang !== 'en' && (
                          <span dir="auto" className="tr-para block text-start text-neutral-800 dark:text-neutral-200">
                            {splitSentences(segment.text).map((sentence, i) => (
                              // dir="auto" per sentence keeps English terms and punctuation in the right place
                              <span key={i} className="tr-text">{highlight(sentence, query)}{' '}</span>
                            ))}
                          </span>
                        )}
                        {showRaw && changed && lang !== 'en' && (
                          <span dir="auto" className="mt-1 block text-start text-xs leading-6 text-neutral-400 line-through decoration-neutral-300 dark:text-neutral-500">
                            {segment.raw}
                          </span>
                        )}
                        {lang !== 'original' && hasEnglish && (
                          <span
                            dir="ltr"
                            className={`block text-left text-sm leading-7 ${
                              lang === 'both'
                                ? 'mt-1 text-neutral-500 dark:text-neutral-400'
                                : 'text-neutral-800 dark:text-neutral-200'
                            }`}
                          >
                            {en ? highlight(en, query) : <span className="italic opacity-60">{t('(edited, translate again)')}</span>}
                          </span>
                        )}
                      </>
                    )}
                  </span>
                  {!editing && (
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      {segment.edited && (
                        <span className="chip bg-amber-50 text-[10px] text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">{t('edited')}</span>
                      )}
                      {onEditSegment && (
                        <button
                          onClick={(e) => { e.stopPropagation(); startEdit(index); }}
                          title={t('Correct this line')}
                          className="icon-btn !p-1 opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
        <p className="border-t border-neutral-200 p-4 text-xs dark:border-neutral-700 text-neutral-400 dark:text-neutral-500">
          {speakers.length > 0
            ? t('Click a line to play it. Select a participant to rename the speaker throughout this meeting.')
            : t('Click any line to jump the player to that moment.')}{' '}
          {onEditSegment && t('Double-click a line (or use the pencil) to correct it.')}
        </p>
      </section>
      <aside className="grid min-w-0 gap-4 sm:max-[991px]:grid-cols-2">
        {outline.length > 0 && <section className="card min-w-0 p-5">
          <h3 className="mb-3 flex items-center gap-2 text-base font-bold"><span className="accent-tile"><ListMusic size={18} /></span> {t('Meeting outline')}</h3>
          <ul className="max-h-72 divide-y divide-neutral-200 overflow-y-auto dark:divide-neutral-700">
            {outline.map((cue,i) => <li key={cue.seconds + '-' + i}><button title={cue.label} onClick={() => { setQuery(''); setFollow(true); onSeek(cue.seconds); }}
              className={`flex w-full items-center justify-between gap-2 py-3 text-start text-sm hover:text-blue-600 ${i === activeCue ? 'font-bold text-blue-700 dark:text-blue-300' : ''}`}>
              <span dir="auto" className="line-clamp-2">{cue.label}</span><span dir="ltr" className="rounded bg-blue-50 px-1.5 font-mono text-xs text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">{formatTime(cue.seconds)}</span>
            </button></li>)}
          </ul>
        </section>}
        {speakers.length > 0 && (
          <div className="card space-y-2 p-5 text-sm">
            <span className="mb-3 flex items-center gap-2 text-base font-bold">
              <Users className="h-3.5 w-3.5" /> {t('Participants')}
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
                    className="w-32 rounded-lg border border-blue-400 px-2 py-1 text-xs outline-none dark:bg-neutral-900"
                    placeholder={t('Speaker name')}
                  />
                </span>
              ) : (
                <button
                  key={speaker}
                  onClick={() => { setEditingSpeaker(speaker); setDraftName(speaker); }}
                  disabled={renaming}
                  title={t('Rename speaker')}
                  className="flex w-full items-center gap-2 rounded-lg py-1 text-start font-semibold hover:text-blue-600"
                >
                  <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-blue-50 text-xs text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">{speaker.slice(0, 1)}</span>{speaker} <Pencil className="h-3 w-3 opacity-50" />
                </button>
              ),
            )}
          </div>
        )}

      </aside>
    </div>
  );
}
