import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/index.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useAction } from '../../app/toast.jsx';
import { Flock } from '../../feathers/Feathers.jsx';
import { Bar, Button, Card, cx, H2, Icon, Meta, Page, StateCard, Tag } from '../../ui/index.jsx';
import { minutes } from '../MeetingCard.jsx';
import { DeleteMeeting } from '../MeetingDialogs.jsx';
import Notes from './Notes.jsx';

export default function Processing({ meeting: m, setMeeting }) {
  const { t, count } = usePrefs();
  const go = useNavigate();
  const [run, busy] = useAction();
  const [removing, setRemoving] = useState(false);
  const facts = <Meta parts={[m.duration && count('minute', minutes(m.duration)), m.filename]} />;
  if (m.status === 'failed')
    return (
      <Page narrow title={m.title} intro={facts}>
        <StateCard
          tone="danger"
          title={t('failedTitle')}
          text={t('failedText')}
          detail={m.error}
          actions={
            <>
              <Button kind="main" busy={!!busy} onClick={() => run(async () => setMeeting(await api.retryMeeting(m.id)))}>
                {t('tryAgain')}
              </Button>
              <Button kind="danger" onClick={() => setRemoving(true)}>
                {t('deleteMeeting')}
              </Button>
            </>
          }
        />
        {removing && <DeleteMeeting meeting={m} onClose={() => setRemoving(false)} onDeleted={() => go('/meetings')} />}
      </Page>
    );
  const step = m.status === 'uploaded' ? 0 : 1;
  const steps = [t('stepUpload'), t('stepWrite'), t('stepSummary')];
  return (
    <Page narrow title={m.title} intro={facts}>
      <div className="hero neon h-60 sm:h-64">
        <Flock scene="write" step={m.progress_total > 0 ? m.progress_done / m.progress_total : 0} />
      </div>
      <Card className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3">
          <H2>{t('preparing')}</H2>
          <Tag>{t(m.status === 'uploaded' ? 'stUploaded' : 'stWorking')}</Tag>
        </div>
        <ol className="flex flex-col gap-3">
          {steps.map((x, i) => {
            const done = i === 0;
            const now = i === 1 && step === 1;
            return (
              <li
                key={x}
                aria-current={now ? 'step' : undefined}
                className={cx('flex items-center gap-3', now && 'font-semibold', !done && !now && 'text-muted')}
              >
                <span
                  className={cx(
                    'inline-flex size-7 shrink-0 items-center justify-center rounded-full',
                    done ? 'bg-success-bg text-success' : now ? 'border-2 border-action' : 'border border-line-strong',
                  )}
                >
                  {done ? (
                    <Icon name="check" size={16} />
                  ) : (
                    now && <span className="size-2.5 animate-pulse rounded-full bg-action motion-reduce:animate-none" />
                  )}
                </span>
                {x}
              </li>
            );
          })}
        </ol>
        {m.progress_total > 0 && (
          <div className="flex flex-col gap-2">
            <Bar thick value={(m.progress_done / m.progress_total) * 100} label={t('progress')} />
            <span role="status">{t('partsWritten', { done: m.progress_done, total: m.progress_total })}</span>
          </div>
        )}
        <p className="text-sm text-muted">{t('canClose')}</p>
      </Card>
      <Card>
        <Notes meeting={m} setMeeting={setMeeting} rows={4} help={t('notesWhileWaiting')} />
      </Card>
      <Button to="/meetings" className="self-start">
        {t('allMeetings')}
      </Button>
    </Page>
  );
}
