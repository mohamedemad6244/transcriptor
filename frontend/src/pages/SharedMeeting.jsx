import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api/index.js';
import { useLoad } from '../app/hooks.js';
import { usePrefs } from '../app/prefs.jsx';
import { H1, Load, Meta, StateCard, Tag } from '../ui/index.jsx';
import { minutes } from './MeetingCard.jsx';
import MeetingReport from './MeetingReport.jsx';
import { PublicBar } from './PublicFrame.jsx';

// Read only, no sign in. Every failure looks the same, so nobody can guess links.
export default function SharedMeeting() {
  const { token } = useParams();
  const { t, longDate, date, count } = usePrefs();
  const load = useLoad(() => api.publicShare(token), [token]);
  useEffect(() => {
    const tag = document.head.appendChild(Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex' }));
    return () => tag.remove();
  }, []);
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-card px-4 py-3 sm:px-8">
        <PublicBar />
      </header>
      <main className="mx-auto flex w-full max-w-[800px] flex-col gap-6 px-4 py-8">
        {load.error && load.error.status !== 0 ? (
          <StateCard title={t('linkClosed')} text={t('linkClosedText')} />
        ) : (
          <Load load={load}>
            {(m) => (
              <>
                <div className="flex flex-col gap-2">
                  <Tag>{m.expires_at ? t('readOnlyUntil', { date: date(m.expires_at) }) : t('readOnly')}</Tag>
                  <H1>
                    <bdi>{m.title}</bdi>
                  </H1>
                  <Meta parts={[longDate(m.created_at), m.duration && count('minute', minutes(m.duration))]} />
                </div>
                <MeetingReport meeting={m} />
                <p className="text-center text-sm text-muted">
                  {t('madeWith')} <a href="/">{t('brand')}</a>
                </p>
              </>
            )}
          </Load>
        )}
      </main>
    </div>
  );
}
