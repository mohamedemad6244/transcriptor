import React, { useEffect, useRef, useState } from 'react';
import { Send, Trash2 } from 'lucide-react';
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
  'What requirements are missing or unclear?',
  'Who owns what, and what are the deadlines?',
  'What decisions were made?',
  'Are there any contradictions in what was said?',
  'What should I ask the client?',
];

export default function AskPanel({ chat, asking, onAsk, onClear, onSeek }: AskPanelProps) {
  const { t } = useI18n();
  const [question, setQuestion] = useState('');
  const bottom = useRef<HTMLDivElement | null>(null);

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth' }); }, [chat.length, asking]);

  const send = (text: string) => {
    if (!text.trim() || asking) return;
    onAsk(text.trim());
    setQuestion('');
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        {suggestions.map((s) => (
          <button
            key={s}
            onClick={() => send(t(s))}
            disabled={asking}
            className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
          >
            {t(s)}
          </button>
        ))}
      </div>

      <div className="card max-h-[50vh] min-h-40 space-y-3 overflow-y-auto p-4">
        {chat.length === 0 && (
          <p className="text-sm text-neutral-400 dark:text-neutral-500">
            {t('Ask anything about the meeting. Answers come only from the transcript and your notes.')}
          </p>
        )}
        {chat.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              dir="auto"
              className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-start text-sm leading-7 ${
                m.role === 'user'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200'
              }`}
            >
              {m.role === 'assistant' ? <TimeLinks text={m.text} onSeek={onSeek} /> : m.text}
            </div>
          </div>
        ))}
        {asking && <p className="text-sm text-neutral-400 dark:text-neutral-500">{t('Thinking...')}</p>}
        <div ref={bottom} />
      </div>

      <form onSubmit={(e) => { e.preventDefault(); send(question); }} className="mt-3 flex gap-2">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={t('Ask about requirements, tasks, decisions...')}
          dir="auto"
          className="input flex-1"
        />
        <button type="submit" disabled={asking || !question.trim()} className="btn-primary">
          <Send className="h-4 w-4" /> {t('Ask')}
        </button>
        {chat.length > 0 && (
          <button type="button" onClick={onClear} title={t('Clear conversation')} className="btn-secondary !px-3">
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </form>
    </div>
  );
}
