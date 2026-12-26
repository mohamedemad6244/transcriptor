import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api/index.js';
import { publicMeeting } from '../api/shapes.js';
import { useLoad } from '../app/hooks.js';
import { usePrefs } from '../app/prefs.jsx';
import { Button, Checkbox, H1, Load, Meta } from '../ui/index.jsx';
import { minutes } from './MeetingCard.jsx';
import MeetingReport from './MeetingReport.jsx';

// Always light, so it looks the same on paper.
export default function PrintMeeting() {
  const { id } = useParams();
  const { t, longDate, count } = usePrefs();
  const [full, setFull] = useState(false);
  const load = useLoad(async () => publicMeeting(await api.meeting(id)), [id]);
  return (
    <div data-theme="light" className="min-h-dvh bg-bg text-ink print:bg-white">
      <main className="mx-auto flex w-full max-w-[800px] flex-col gap-6 px-4 py-8 print:max-w-none print:p-0 [&_section]:break-inside-avoid">
        <div className="flex flex-wrap items-center gap-3 print:hidden">
          <Button to={`/meetings/${id}`}>{t('back')}</Button>
          <Checkbox className="flex-1" label={t('includeTranscript')} checked={full} onChange={(e) => setFull(e.target.checked)} />
          <Button kind="main" disabled={!load.data} onClick={() => print()}>
            {t('print')}
          </Button>
        </div>
        <Load load={load}>
          {(m) => (
            <>
              <div className="flex flex-col gap-2">
                <img src="/brand/lockup-arabic.svg" alt={t('brand')} className="h-12 self-start" />
                <H1>
                  <bdi>{m.title}</bdi>
                </H1>
                <Meta parts={[longDate(m.created_at), m.duration && count('minute', minutes(m.duration))]} />
              </div>
              <MeetingReport meeting={full ? m : { ...m, segments: [] }} />
            </>
          )}
        </Load>
      </main>
    </div>
  );
}
