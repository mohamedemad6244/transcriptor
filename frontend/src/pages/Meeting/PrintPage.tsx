import PageArtwork from '../../components/ui/PageArtwork';
import React, { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Loader2, Printer } from 'lucide-react';
import { useMeeting } from '../../hooks/useApi';
import { formatTime } from '../../utils/time';
import { useI18n } from '../../i18n';

/** Numbered section with a coloured heading bar; kept together on one page when small. */
function Section({ n, title, children, tone = 'indigo', breakable = false }: {
  n: number; title: string; children: React.ReactNode; tone?: 'indigo' | 'amber' | 'red' | 'emerald'; breakable?: boolean;
}) {
  return (
    <section className={`report-section ${breakable ? '' : 'print-avoid-break'}`}>
      <h2 className={`report-h2 report-h2-${tone}`}>
        <span className="report-num">{n}</span>{title}
      </h2>
      {children}
    </section>
  );
}

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="report-list">
      {items.map((x, i) => <li key={i} dir="auto">{x}</li>)}
    </ul>
  );
}

/**
 * A paper-styled meeting report. The browser's "Save as PDF" turns it into a PDF with
 * correct Arabic shaping, which server-side PDF libraries on Windows do poorly.
 */
export default function PrintPage() {
  const { id = '' } = useParams();
  const { t, locale } = useI18n();
  const { data: meeting, isLoading } = useMeeting(id);

  useEffect(() => {
    if (meeting) {
      document.title = meeting.title;
      const timer = setTimeout(() => window.print(), 600);
      return () => clearTimeout(timer);
    }
  }, [meeting?.id]);

  if (isLoading || !meeting) {
    return <div className="flex justify-center py-24 text-neutral-400"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  }
  const s = meeting.summary;
  const a = meeting.analysis;
  const date = new Date(meeting.created_at + 'Z');

  // Section numbers follow what is actually present.
  let n = 0;
  const next = () => ++n;

  const meta: [string, string][] = [
    [t('Date'), date.toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' })],
    [t('Duration'), meeting.duration ? formatTime(meeting.duration) : '-'],
    [t('Created by'), (meeting as any).owner_name || '-'],
    [t('Project'), (meeting as any).project_name || '-'],
  ];

  return (
    <div className="report">
      <div className="report-toolbar print:hidden">
        <p>{t('Use "Save as PDF" in the print dialog.')}</p>
        <button onClick={() => window.print()} className="btn-primary"><Printer className="h-4 w-4" /> {t('Print / Save as PDF')}</button>
      </div>

      <div className="report-page">
        {/* Cover header */}
        <header className="report-header">
        <PageArtwork variant="report" />
          <div className="report-brand flex items-center gap-3"><img src="/brand/lockup-horizontal-night.svg" alt="MeetScribe" className="h-6" /> {t('Meeting report')}</div>
          <h1 dir="auto">{meeting.title}</h1>
          {meeting.context && <p dir="auto" className="report-context">{meeting.context}</p>}
          <dl className="report-meta">
            {meta.map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd dir="auto">{v}</dd></div>
            ))}
          </dl>
        </header>

        {s && (
          <>
            <Section n={next()} title={t('Summary')}>
              <p dir="auto" className="report-summary">{s.summary}</p>
            </Section>

            {!!s.decisions?.length && (
              <Section n={next()} title={t('Decisions')} tone="emerald"><Bullets items={s.decisions} /></Section>
            )}

            {!!s.action_items?.length && (
              <Section n={next()} title={t('Action items')} tone="emerald" breakable>
                <table className="report-table">
                  <thead><tr>
                    <th style={{ width: '2rem' }}>#</th>
                    <th>{t('Task')}</th>
                    <th style={{ width: '18%' }}>{t('Owner')}</th>
                    <th style={{ width: '16%' }}>{t('Due')}</th>
                    <th style={{ width: '4.5rem' }}>{t('At')}</th>
                  </tr></thead>
                  <tbody>
                    {s.action_items.map((x, i) => (
                      <tr key={i}>
                        <td className="report-muted">{i + 1}</td>
                        <td dir="auto">{x.task}</td>
                        <td dir="auto">{x.owner || <span className="report-warn">{t('Unassigned')}</span>}</td>
                        <td dir="auto">{x.due || <span className="report-warn">{t('No date')}</span>}</td>
                        <td dir="ltr" className="report-mono">{x.time || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Section>
            )}

            {!!s.risks?.length && <Section n={next()} title={t('Risks')} tone="amber"><Bullets items={s.risks} /></Section>}
            {!!s.open_questions?.length && <Section n={next()} title={t('Open questions')}><Bullets items={s.open_questions} /></Section>}
            {!!s.next_steps?.length && <Section n={next()} title={t('Next steps')}><Bullets items={s.next_steps} /></Section>}
          </>
        )}

        {a && (
          <>
            {!!a.requirements?.length && (
              <Section n={next()} title={t('Mentioned requirements')} breakable>
                <table className="report-table">
                  <thead><tr>
                    <th style={{ width: '3rem' }}>ID</th>
                    <th>{t('Requirement')}</th>
                    <th style={{ width: '14%' }}>{t('Type')}</th>
                    <th style={{ width: '12%' }}>{t('Priority')}</th>
                    <th style={{ width: '4.5rem' }}>{t('At')}</th>
                  </tr></thead>
                  <tbody>
                    {a.requirements.map((r) => (
                      <tr key={r.id}>
                        <td dir="ltr" className="report-mono report-strong">{r.id}</td>
                        <td dir="auto">
                          {r.text}
                          {r.clear === false && <span className="report-tag">{t('Unclear')}</span>}
                        </td>
                        <td>{r.type ? t(r.type) : '-'}</td>
                        <td>{t(r.priority ? r.priority[0].toUpperCase() + r.priority.slice(1) : 'Unknown')}</td>
                        <td dir="ltr" className="report-mono">{r.time || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Section>
            )}
            {!!a.missing?.length && (
              <Section n={next()} title={t('Missing requirements')} tone="amber">
                <Bullets items={a.missing.map((m) => `${m.area}: ${m.why}`)} />
              </Section>
            )}
            {!!a.unclear?.length && (
              <Section n={next()} title={t('Unclear')} tone="amber">
                <Bullets items={a.unclear.map((u) => `${u.item} ← ${u.question}`)} />
              </Section>
            )}
            {!!a.conflicts?.length && (
              <Section n={next()} title={t('Conflicts')} tone="red">
                <Bullets items={a.conflicts.map((c) => `${c.a} ≠ ${c.b}${c.time ? ` [${c.time}]` : ''}`)} />
              </Section>
            )}
            {!!a.questions_to_ask?.length && (
              <Section n={next()} title={t('Questions to ask the client or team')}><Bullets items={a.questions_to_ask} /></Section>
            )}
          </>
        )}

        {meeting.notes?.trim() && (
          <Section n={next()} title={t('My notes')}>
            <p dir="auto" className="report-notes">{meeting.notes}</p>
          </Section>
        )}

        <section className="report-section report-transcript">
          <h2 className="report-h2 report-h2-indigo"><span className="report-num">{next()}</span>{t('Transcript')}</h2>
          <table className="report-table report-table-plain">
            <tbody>
              {meeting.segments.map((seg, i) => (
                <tr key={i}>
                  <td dir="ltr" className="report-mono report-muted" style={{ width: '4.5rem' }}>{formatTime(seg.start)}</td>
                  <td dir="auto">
                    {seg.speaker && <strong className="report-speaker">{seg.speaker}: </strong>}
                    {seg.text}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <footer className="report-footer">
          {t('Generated by MeetScribe')} · {new Date().toLocaleDateString(locale, { dateStyle: 'medium' })} ·{' '}
          {t('Summaries and analysis are generated from the transcript. Review the transcript before acting on any decision or task.')}
        </footer>
      </div>
    </div>
  );
}
