import React, { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Loader2, Printer } from 'lucide-react';
import { useMeeting } from '../../hooks/useApi';
import { formatTime } from '../../utils/time';
import { useI18n } from '../../i18n';

function List({ title, items }: { title: string; items?: string[] }) {
  if (!items?.length) return null;
  return (
    <section className="print-avoid-break mt-5">
      <h2 className="mb-1 text-base font-semibold">{title}</h2>
      <ul className="list-disc ps-5 text-sm leading-7">{items.map((x, i) => <li key={i} dir="auto" className="text-start">{x}</li>)}</ul>
    </section>
  );
}

/**
 * A clean, paper-styled report. The browser's "Save as PDF" turns it into a PDF with
 * correct Arabic shaping, which server-side PDF libraries on Windows do poorly.
 */
export default function PrintPage() {
  const { id = '' } = useParams();
  const { t, locale } = useI18n();
  const { data: meeting, isLoading } = useMeeting(id);

  useEffect(() => {
    if (meeting) {
      document.title = meeting.title;
      const timer = setTimeout(() => window.print(), 400);
      return () => clearTimeout(timer);
    }
  }, [meeting?.id]);

  if (isLoading || !meeting) {
    return <div className="flex justify-center py-24 text-neutral-400"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  }
  const s = meeting.summary;
  const a = meeting.analysis;

  return (
    <div className="mx-auto max-w-3xl bg-white p-8 text-neutral-900 print:max-w-none print:p-0">
      <div className="mb-6 flex items-center justify-between print:hidden">
        <p className="text-sm text-neutral-500">{t('Use "Save as PDF" in the print dialog.')}</p>
        <button onClick={() => window.print()} className="btn-primary"><Printer className="h-4 w-4" /> {t('Print / Save as PDF')}</button>
      </div>

      <h1 dir="auto" className="text-start text-2xl font-bold">{meeting.title}</h1>
      <p className="mt-1 text-sm text-neutral-500">
        {new Date(meeting.created_at + 'Z').toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' })}
        {meeting.duration ? ` · ${formatTime(meeting.duration)}` : ''}
      </p>
      {meeting.context && <p dir="auto" className="mt-2 text-start text-sm">{meeting.context}</p>}

      {s && (
        <>
          <section className="mt-6 rounded-lg border border-neutral-300 p-4 text-sm leading-8" dir="auto" style={{ textAlign: 'start' }}>{s.summary}</section>
          <List title={t('Decisions')} items={s.decisions} />
          {!!s.action_items?.length && (
            <section className="print-avoid-break mt-5">
              <h2 className="mb-1 text-base font-semibold">{t('Action items')}</h2>
              <table className="w-full border-collapse text-start text-sm">
                <thead><tr className="border-b border-neutral-400">
                  <th className="p-1.5 text-start">{t('Task')}</th><th className="p-1.5 text-start">{t('Owner')}</th><th className="p-1.5 text-start">{t('Due')}</th>
                </tr></thead>
                <tbody>
                  {s.action_items.map((x, i) => (
                    <tr key={i} className="border-b border-neutral-200">
                      <td className="p-1.5" dir="auto">{x.task}</td><td className="p-1.5">{x.owner || '-'}</td><td className="p-1.5">{x.due || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          <List title={t('Risks')} items={s.risks} />
          <List title={t('Open questions')} items={s.open_questions} />
          <List title={t('Next steps')} items={s.next_steps} />
        </>
      )}

      {a && (
        <>
          <List title={t('Mentioned requirements')} items={(a.requirements || []).map((r) => `${r.id}: ${r.text}`)} />
          <List title={t('Missing requirements')} items={(a.missing || []).map((m) => `${m.area}: ${m.why}`)} />
          <List title={t('Questions to ask the client or team')} items={a.questions_to_ask} />
        </>
      )}

      {meeting.notes?.trim() && (
        <section className="mt-5">
          <h2 className="mb-1 text-base font-semibold">{t('My notes')}</h2>
          <p dir="auto" className="whitespace-pre-wrap text-start text-sm leading-7">{meeting.notes}</p>
        </section>
      )}

      <section className="mt-8 print:break-before-page">
        <h2 className="mb-2 text-base font-semibold">{t('Transcript')}</h2>
        {meeting.segments.map((seg, i) => (
          <p key={i} className="flex gap-3 py-1 text-sm leading-7">
            <span dir="ltr" className="shrink-0 font-mono text-xs text-neutral-500">{formatTime(seg.start)}</span>
            <span dir="auto" className="min-w-0 flex-1 text-start">{seg.speaker ? `${seg.speaker}: ` : ''}{seg.text}</span>
          </p>
        ))}
      </section>
    </div>
  );
}
