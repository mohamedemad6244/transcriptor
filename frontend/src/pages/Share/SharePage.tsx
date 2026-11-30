import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AudioLines, CalendarDays, Clock, Languages, Link2Off, Loader2 } from 'lucide-react';
import { apiService } from '../../services/api';
import { formatTime } from '../../utils/time';
import { useI18n } from '../../i18n';
import { PublicShare } from '../../types';

function Block({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <section className="card p-5">
      <h2 className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">{title}</h2>
      <ul className="list-disc space-y-1 ps-5 text-sm leading-7">
        {items.map((item, i) => <li key={i} dir="auto" className="text-start">{item}</li>)}
      </ul>
    </section>
  );
}

/** Public, read-only view of a shared meeting. Works without signing in. */
export default function SharePage() {
  const { token = '' } = useParams();
  const { t, locale, lang, setLang } = useI18n();
  const [data, setData] = useState<PublicShare | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiService.getPublicShare(token).then(setData).catch(() => setError(t('This link is not valid or has expired.')));
  }, [token]);

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      <header className="border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <span className="flex items-center gap-2 font-semibold">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
              <AudioLines className="h-4 w-4" />
            </span>
            MeetScribe
          </span>
          <button onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} className="icon-btn text-xs font-semibold">
            <Languages className="h-4 w-4" /> <span className="ms-1">{lang === 'ar' ? 'EN' : 'ع'}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-4 py-8">
        {!data && !error && <div className="flex justify-center py-20 text-neutral-400"><Loader2 className="h-6 w-6 animate-spin" /></div>}
        {error && (
          <div className="card flex flex-col items-center p-10 text-center">
            <Link2Off className="mb-3 h-8 w-8 text-neutral-400" />
            <p className="text-sm text-neutral-600 dark:text-neutral-300">{error}</p>
          </div>
        )}
        {data && (
          <>
            <div>
              <h1 dir="auto" className="text-start text-2xl font-semibold">{data.title}</h1>
              <div className="mt-2 flex flex-wrap gap-2 text-xs text-neutral-500">
                {data.date && (
                  <span className="chip bg-neutral-100 dark:bg-neutral-800">
                    <CalendarDays className="h-3 w-3" /> {new Date(data.date + 'Z').toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}
                  </span>
                )}
                {data.duration ? <span className="chip bg-neutral-100 dark:bg-neutral-800"><Clock className="h-3 w-3" /> {formatTime(data.duration)}</span> : null}
              </div>
            </div>

            {data.summary ? (
              <>
                <section className="rounded-xl border border-indigo-200 bg-indigo-50 p-5 text-sm leading-8 dark:border-indigo-500/30 dark:bg-indigo-500/10" dir="auto" style={{ textAlign: 'start' }}>
                  {data.summary.summary}
                </section>
                <Block title={t('Decisions')} items={data.summary.decisions} />
                {data.summary.action_items.length > 0 && (
                  <section className="card p-5">
                    <h2 className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t('Action items')}</h2>
                    <ul className="space-y-2 text-sm">
                      {data.summary.action_items.map((a, i) => (
                        <li key={i} className="rounded-lg border border-neutral-100 p-3 dark:border-neutral-800">
                          <p dir="auto" className="text-start">{a.task}</p>
                          <p className="mt-1 text-xs text-neutral-500">
                            {t('Owner')}: {a.owner || t('Unassigned')} · {t('Due')}: {a.due || t('No date')}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                <Block title={t('Risks')} items={data.summary.risks} />
                <Block title={t('Open questions')} items={data.summary.open_questions} />
                <Block title={t('Next steps')} items={data.summary.next_steps} />
              </>
            ) : (
              <p className="text-sm text-neutral-500">{t('No summary yet')}</p>
            )}

            {data.transcript && (
              <section className="card divide-y divide-neutral-100 dark:divide-neutral-800">
                <h2 className="px-5 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t('Transcript')}</h2>
                {data.transcript.map((line, i) => (
                  <div key={i} className="flex gap-3 px-5 py-2.5">
                    <span dir="ltr" className="mt-1 h-fit shrink-0 rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs dark:bg-neutral-800">{formatTime(line.start)}</span>
                    <p dir="auto" className="tr-text min-w-0 flex-1 text-start">
                      {line.speaker && <span className="me-1 font-semibold text-indigo-600">{line.speaker}:</span>}
                      {line.text}
                    </p>
                  </div>
                ))}
              </section>
            )}

            <p className="pt-4 text-center text-xs text-neutral-400">
              {data.expires_at
                ? t('Shared with MeetScribe · link valid until {date}', { date: new Date(data.expires_at + 'Z').toLocaleDateString(locale) })
                : t('Shared with MeetScribe')}
            </p>
          </>
        )}
      </main>
    </div>
  );
}
