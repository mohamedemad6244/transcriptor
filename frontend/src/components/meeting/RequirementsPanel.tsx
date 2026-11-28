import React from 'react';
import { ClipboardCheck, RefreshCw } from 'lucide-react';
import { MeetingAnalysis } from '../../types';
import ListBlock from '../ui/ListBlock';
import TimeLinks from '../ui/TimeLinks';

interface RequirementsPanelProps {
  analysis?: MeetingAnalysis | null;
  loading: boolean;
  onGenerate: () => void;
  onSeek: (seconds: number) => void;
}

const priorityStyle: Record<string, string> = {
  high: 'bg-red-100 text-red-700',
  medium: 'bg-amber-100 text-amber-700',
  low: 'bg-slate-100 text-slate-600',
};
const priorityLabel: Record<string, string> = { high: 'عالية', medium: 'متوسطة', low: 'منخفضة', unknown: 'غير محددة' };

export default function RequirementsPanel({ analysis, loading, onGenerate, onSeek }: RequirementsPanelProps) {
  if (!analysis) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <p className="mb-4 text-sm text-slate-600">هيطلّع المتطلبات اللي اتذكرت، واللي ناقص، واللي مش واضح، والتعارضات، وأسئلة تتسأل قبل ما تبدأ.</p>
        <button onClick={onGenerate} disabled={loading} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          <ClipboardCheck className="h-4 w-4" /> {loading ? 'جاري التحليل...' : 'حلّل المتطلبات'}
        </button>
      </div>
    );
  }

  const requirements = analysis.requirements ?? [];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-bold">تحليل المتطلبات ({requirements.length})</h2>
        <button onClick={onGenerate} disabled={loading} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50 disabled:opacity-50">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> {loading ? 'جاري التحديث...' : 'حدّث التحليل'}
        </button>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="mb-2 text-sm font-bold text-slate-700">المتطلبات المذكورة</h3>
        {requirements.length === 0 ? <p className="text-sm text-slate-400">مفيش متطلبات واضحة في الاجتماع</p> : (
          <ul className="space-y-2">
            {requirements.map((r) => (
              <li key={r.id} className="rounded-lg border border-slate-100 p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span dir="ltr" className="font-mono text-xs font-bold text-indigo-700">{r.id}</span>
                  <span className="text-xs text-slate-500">{r.type}</span>
                  <span className={`rounded px-1.5 text-xs ${priorityStyle[r.priority ?? ''] ?? 'bg-slate-100 text-slate-600'}`}>
                    {priorityLabel[r.priority ?? 'unknown'] ?? r.priority}
                  </span>
                  {r.clear === false && <span className="rounded bg-amber-100 px-1.5 text-xs text-amber-700">غير واضح</span>}
                  {r.time && <TimeLinks text={`[${r.time}]`} onSeek={onSeek} />}
                </div>
                <p className="mt-1 leading-7">{r.text}</p>
                {r.evidence && <p className="mt-1 text-xs text-slate-500">"{r.evidence}"</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
        <h3 className="mb-2 text-sm font-bold text-slate-700">متطلبات ناقصة</h3>
        {(analysis.missing ?? []).length === 0 ? <p className="text-sm text-slate-400">لا يوجد</p> : (
          <ul className="space-y-2 text-sm">
            {analysis.missing!.map((m, i) => (
              <li key={i}><span className="font-semibold">{m.area}:</span> {m.why}</li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="mb-2 text-sm font-bold text-slate-700">غير واضح</h3>
        {(analysis.unclear ?? []).length === 0 ? <p className="text-sm text-slate-400">لا يوجد</p> : (
          <ul className="space-y-2 text-sm">
            {analysis.unclear!.map((u, i) => (
              <li key={i}>{u.item} <span className="text-indigo-700">← {u.question}</span></li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-red-200 bg-red-50 p-4">
        <h3 className="mb-2 text-sm font-bold text-slate-700">تعارضات</h3>
        {(analysis.conflicts ?? []).length === 0 ? <p className="text-sm text-slate-400">لا يوجد</p> : (
          <ul className="space-y-2 text-sm">
            {analysis.conflicts!.map((c, i) => (
              <li key={i}>
                {c.a} <span className="font-bold text-red-700">≠</span> {c.b}{' '}
                {c.time && <TimeLinks text={`[${c.time}]`} onSeek={onSeek} />}
              </li>
            ))}
          </ul>
        )}
      </section>

      <ListBlock title="أسئلة تتسأل للعميل أو الفريق" items={analysis.questions_to_ask} />
    </div>
  );
}
