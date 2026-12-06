import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardList, Loader2, MessageCircleQuestion, Send, Trash2, Users } from 'lucide-react';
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
  { text: 'What requirements are missing or unclear?', icon: ClipboardList },
  { text: 'Who owns what, and what are the deadlines?', icon: Users },
  { text: 'What decisions were made?', icon: CheckCircle2 },
  { text: 'Are there any contradictions in what was said?', icon: AlertTriangle },
  { text: 'What should I ask the client?', icon: MessageCircleQuestion },
];

export default function AskPanel({ chat, asking, onAsk, onClear, onSeek }: AskPanelProps) {
  const { t } = useI18n();
  const [question, setQuestion] = useState('');
  const conversation = useRef<HTMLDivElement | null>(null);
  // The question just sent, shown right away until the server returns the updated chat.
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => { if (!asking) setPending(null); }, [asking]);
  useEffect(() => { if (conversation.current) conversation.current.scrollTop = conversation.current.scrollHeight; }, [chat.length, asking, pending]);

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
      <div className="flex items-center justify-between gap-2 px-[22px] py-5">
        <div className="flex items-center gap-2.5">
          <span className="accent-tile">
            <MessageCircleQuestion className="h-5 w-5" />
          </span>
          <div>
            <h2 className="panel-heading">{t('Ask the meeting')}</h2>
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

      {!empty && <div ref={conversation} className="max-h-[min(55vh,360px)] overflow-y-auto px-5">
          <div className="space-y-4">
            {chat.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  dir="auto"
                  className={`max-w-[95%] whitespace-pre-wrap wrap-anywhere sm:max-w-[85%] rounded-2xl px-4 py-2.5 text-start text-[15px] leading-7 shadow-sm ${
                    m.role === 'user'
                      ? 'rounded-ee-md bg-blue-50 text-blue-950 dark:bg-blue-500/15 dark:text-blue-100'
                      : 'rounded-es-md border border-neutral-200 bg-neutral-50 text-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'
                  }`}
                >
                  {m.role === 'assistant' ? <TimeLinks text={m.text} onSeek={onSeek} /> : m.text}
                </div>
              </div>
            ))}
            {asking && pending && (
              <div className="flex justify-end">
                <div dir="auto" className="max-w-[95%] whitespace-pre-wrap wrap-anywhere sm:max-w-[85%] rounded-2xl rounded-ee-md bg-blue-50 px-4 py-2.5 text-start text-[15px] leading-7 text-blue-950 dark:bg-blue-500/15 dark:text-blue-100 opacity-80 shadow-sm">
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
      </div>}

      {/* Composer */}
      <div className="px-[22px] pb-5 pt-2">
          <div className="mb-4 flex flex-wrap gap-2">
            {suggestions.map(({ text, icon: Icon }) => (
              <button key={text} onClick={() => send(t(text))} disabled={asking}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--workspace-tint)] px-3 py-1 text-start text-xs font-semibold text-[var(--workspace-link)] hover:underline disabled:opacity-50">
                <Icon className="h-3.5 w-3.5" /> {t(text)}
              </button>
            ))}
          </div>
        <form onSubmit={(e) => { e.preventDefault(); send(question); }}
          className="flex items-center gap-3">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t('Ask about requirements, tasks, decisions...')}
            dir="auto"
            className="input min-w-0 flex-1"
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
