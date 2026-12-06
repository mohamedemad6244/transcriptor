import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardList, Loader2, MessageCircleQuestion, Send, Sparkles, Trash2, Users } from 'lucide-react';
import { ChatMessage } from '../../types';
import TimeLinks from '../ui/TimeLinks';
import { useI18n } from '../../i18n';

interface AskPanelProps {
  chat: ChatMessage[];
  asking: boolean;
  onAsk: (question: string) => void;
  onClear: () => void;
  onSeek: (seconds: number) => void;
}

const suggestions = [
  { text: 'What requirements are missing or unclear?', icon: ClipboardList, tone: 'text-blue-600 bg-blue-100 dark:bg-blue-500/15 dark:text-blue-300' },
  { text: 'Who owns what, and what are the deadlines?', icon: Users, tone: 'text-sky-600 bg-sky-100 dark:bg-sky-500/15 dark:text-sky-300' },
  { text: 'What decisions were made?', icon: CheckCircle2, tone: 'text-emerald-600 bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300' },
  { text: 'Are there any contradictions in what was said?', icon: AlertTriangle, tone: 'text-amber-600 bg-amber-100 dark:bg-amber-500/15 dark:text-amber-300' },
  { text: 'What should I ask the client?', icon: MessageCircleQuestion, tone: 'text-violet-600 bg-violet-100 dark:bg-violet-500/15 dark:text-violet-300' },
];

export default function AskPanel({ chat, asking, onAsk, onClear, onSeek }: AskPanelProps) {
  const { t } = useI18n();
  const [question, setQuestion] = useState('');
  const bottom = useRef<HTMLDivElement | null>(null);
  // The question just sent, shown right away until the server returns the updated chat.
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => { if (!asking) setPending(null); }, [asking]);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [chat.length, asking, pending]);

  const send = (text: string) => {
    if (!text.trim() || asking) return;
    setPending(text.trim());
    onAsk(text.trim());
    setQuestion('');
  };

  const empty = chat.length === 0 && !pending && !asking;

  return (
    <div className="card overflow-hidden !p-0">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-neutral-100 px-5 py-3 dark:border-neutral-800">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold">{t('Ask the meeting')}</p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {t('Answers come only from the transcript and your notes.')}
            </p>
          </div>
        </div>
        {!empty && (
          <button type="button" onClick={onClear}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-neutral-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400">
            <Trash2 className="h-3.5 w-3.5" /> {t('Clear conversation')}
          </button>
        )}
      </div>

      {/* Conversation / suggestions */}
      <div className="max-h-[55vh] min-h-56 overflow-y-auto px-5 py-4">
        {empty ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {suggestions.map(({ text, icon: Icon, tone }) => (
              <button
                key={text}
                onClick={() => send(t(text))}
                disabled={asking}
                className="group flex items-start gap-3 rounded-xl border border-neutral-200 bg-white p-4 text-start shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:hover:border-blue-500/50"
              >
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tone}`}>
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <span dir="auto" className="text-sm font-medium leading-6 text-neutral-700 group-hover:text-blue-700 dark:text-neutral-200 dark:group-hover:text-blue-300">
                  {t(text)}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            {chat.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  dir="auto"
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-start text-[15px] leading-7 shadow-sm ${
                    m.role === 'user'
                      ? 'rounded-ee-md bg-blue-600 text-white'
                      : 'rounded-es-md border border-neutral-200 bg-neutral-50 text-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'
                  }`}
                >
                  {m.role === 'assistant' ? <TimeLinks text={m.text} onSeek={onSeek} /> : m.text}
                </div>
              </div>
            ))}
            {asking && pending && (
              <div className="flex justify-end">
                <div dir="auto" className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-ee-md bg-blue-600 px-4 py-2.5 text-start text-[15px] leading-7 text-white opacity-80 shadow-sm">
                  {pending}
                </div>
              </div>
            )}
            {asking && (
              <div className="flex justify-start">
                <div className="flex items-center gap-3 rounded-2xl rounded-es-md border border-neutral-200 bg-neutral-50 px-4 py-3 shadow-sm dark:border-neutral-700 dark:bg-neutral-800">
                  <span className="flex gap-1">
                    {[0, 150, 300].map((d) => (
                      <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-blue-500" style={{ animationDelay: `${d}ms` }} />
                    ))}
                  </span>
                  <span className="text-sm text-neutral-500 dark:text-neutral-400">{t('Reading the transcript...')}</span>
                </div>
              </div>
            )}
          </div>
        )}
        <div ref={bottom} />
      </div>

      {/* Composer */}
      <div className="border-t border-neutral-100 bg-neutral-50/70 px-5 py-4 dark:border-neutral-800 dark:bg-neutral-900/40">
        {!empty && (
          <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
            {suggestions.map(({ text, icon: Icon }) => (
              <button key={text} onClick={() => send(t(text))} disabled={asking}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-600 hover:border-blue-300 hover:text-blue-700 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:text-blue-300">
                <Icon className="h-3.5 w-3.5" /> {t(text)}
              </button>
            ))}
          </div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); send(question); }}
          className="flex items-center gap-2 rounded-2xl border border-neutral-200 bg-white p-1.5 shadow-sm focus-within:border-blue-400 focus-within:ring-4 focus-within:ring-blue-500/10 dark:border-neutral-700 dark:bg-neutral-900">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t('Ask about requirements, tasks, decisions...')}
            dir="auto"
            className="min-w-0 flex-1 bg-transparent px-3 py-2 text-[15px] outline-none placeholder:text-neutral-400"
          />
          <button type="submit" disabled={asking || !question.trim()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none">
            {asking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4 rtl:-scale-x-100" />}
            {t('Ask')}
          </button>
        </form>
      </div>
    </div>
  );
}
