import React, { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatTime } from '../../utils/time';

interface NotesPanelProps {
  savedNotes: string;
  currentTime: number;
  onSave: (notes: string) => void;
  saving: boolean;
}

export default function NotesPanel({ savedNotes, currentTime, onSave, saving }: NotesPanelProps) {
  const [text, setText] = useState(savedNotes);
  const [dirty, setDirty] = useState(false);
  const area = useRef<HTMLTextAreaElement | null>(null);

  // Save 1.5 s after the last keystroke
  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => { onSave(text); setDirty(false); }, 1500);
    return () => clearTimeout(timer);
  }, [text, dirty]);

  const insertTime = () => {
    const stamp = `[${formatTime(currentTime)}] `;
    const el = area.current;
    const at = el ? el.selectionStart : text.length;
    setText(text.slice(0, at) + stamp + text.slice(at));
    setDirty(true);
    setTimeout(() => el?.focus(), 0);
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button onClick={insertTime} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50">
          <Clock className="h-3.5 w-3.5" /> أضف وقت التشغيل الحالي ({formatTime(currentTime)})
        </button>
        <span className="text-xs text-slate-400">{dirty ? 'لسه بيتحفظ...' : saving ? 'بيتحفظ...' : 'اتحفظ'}</span>
      </div>
      <textarea
        ref={area}
        value={text}
        onChange={(e) => { setText(e.target.value); setDirty(true); }}
        rows={16}
        placeholder="اكتب ملاحظاتك هنا: قرارات، مخاوف، حاجات تتابعها..."
        className="w-full rounded-xl border border-slate-300 bg-white p-4 text-sm leading-8 outline-none focus:border-indigo-500"
      />
      <p className="mt-2 text-xs text-slate-400">الملاحظات بتتحفظ لوحدها وبتدخل في الملخص وتحليل المتطلبات والأسئلة.</p>
    </div>
  );
}
