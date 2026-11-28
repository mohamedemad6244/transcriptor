import React, { useEffect, useRef, useState } from 'react';
import { Send, Trash2 } from 'lucide-react';
import { ChatMessage } from '../../types';
import TimeLinks from '../ui/TimeLinks';

interface AskPanelProps {
  chat: ChatMessage[];
  asking: boolean;
  onAsk: (question: string) => void;
  onClear: () => void;
  onSeek: (seconds: number) => void;
}

const suggestions = [
  'إيه المتطلبات الناقصة أو اللي مش واضحة؟',
  'مين المسؤول عن إيه، وإيه المواعيد؟',
  'إيه القرارات اللي اتاخدت؟',
  'فيه تعارض بين اللي اتقال؟',
  'إيه الأسئلة اللي لازم أسألها للعميل؟',
];

export default function AskPanel({ chat, asking, onAsk, onClear, onSeek }: AskPanelProps) {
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
          <button key={s} onClick={() => send(s)} disabled={asking} className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs text-indigo-700 hover:bg-indigo-100 disabled:opacity-50">
            {s}
          </button>
        ))}
      </div>

      <div className="max-h-[50vh] min-h-40 space-y-3 overflow-y-auto rounded-xl border border-slate-200 bg-white p-4">
        {chat.length === 0 && <p className="text-sm text-slate-400">اسأل أي حاجة عن الاجتماع. الإجابة من النص والملاحظات بس.</p>}
        {chat.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-start' : 'justify-end'}`}>
            <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm leading-7 ${m.role === 'user' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-800'}`}>
              {m.role === 'assistant' ? <TimeLinks text={m.text} onSeek={onSeek} /> : m.text}
            </div>
          </div>
        ))}
        {asking && <p className="text-sm text-slate-400">بيفكّر...</p>}
        <div ref={bottom} />
      </div>

      <form onSubmit={(e) => { e.preventDefault(); send(question); }} className="mt-3 flex gap-2">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="اسأل عن المتطلبات، المهام، القرارات..."
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
        />
        <button type="submit" disabled={asking || !question.trim()} className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          <Send className="h-4 w-4 -scale-x-100" /> اسأل
        </button>
        {chat.length > 0 && (
          <button type="button" onClick={onClear} title="امسح المحادثة" className="rounded-lg border border-slate-300 px-3 text-slate-500 hover:bg-slate-50">
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </form>
    </div>
  );
}
