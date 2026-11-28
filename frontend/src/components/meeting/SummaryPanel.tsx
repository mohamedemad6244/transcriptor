import React from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import { MeetingSummary } from '../../types';
import ListBlock from '../ui/ListBlock';
import TimeLinks from '../ui/TimeLinks';

interface SummaryPanelProps {
  summary?: MeetingSummary | null;
  loading: boolean;
  onGenerate: () => void;
  onSeek: (seconds: number) => void;
}

export default function SummaryPanel({ summary, loading, onGenerate, onSeek }: SummaryPanelProps) {
  if (!summary) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <p className="mb-4 text-sm text-slate-600">لسه مفيش ملخص. هيطلع: ملخص، قرارات، مهام بالمسؤول والموعد، مخاطر، وأسئلة مفتوحة.</p>
        <button onClick={onGenerate} disabled={loading} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          <Sparkles className="h-4 w-4" /> {loading ? 'جاري التلخيص...' : 'لخّص الاجتماع'}
        </button>
        <p className="mt-3 text-xs text-slate-400">الملاحظات اللي كتبتها بتدخل في الملخص.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-bold">الملخص</h2>
        <button onClick={onGenerate} disabled={loading} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50 disabled:opacity-50">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> {loading ? 'جاري التحديث...' : 'حدّث الملخص'}
        </button>
      </div>

      <section className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm leading-8">{summary.summary}</section>

      <ListBlock title="القرارات" items={summary.decisions} />

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="mb-2 text-sm font-bold text-slate-700">المهام</h3>
        {(summary.action_items ?? []).length === 0 ? (
          <p className="text-sm text-slate-400">لا يوجد</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="text-xs text-slate-500">
                <tr><th className="p-2 text-start">المهمة</th><th className="p-2 text-start">المسؤول</th><th className="p-2 text-start">الموعد</th><th className="p-2 text-start">الوقت</th></tr>
              </thead>
              <tbody>
                {summary.action_items!.map((a, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="p-2">{a.task}</td>
                    <td className="p-2">{a.owner || <span className="text-amber-600">غير محدد</span>}</td>
                    <td className="p-2">{a.due || <span className="text-amber-600">غير محدد</span>}</td>
                    <td className="p-2">{a.time ? <TimeLinks text={`[${a.time}]`} onSeek={onSeek} /> : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ListBlock title="المخاطر" items={summary.risks} tone="warning" />
      <ListBlock title="أسئلة مفتوحة" items={summary.open_questions} />
      <ListBlock title="الخطوات الجاية" items={summary.next_steps} />
    </div>
  );
}
