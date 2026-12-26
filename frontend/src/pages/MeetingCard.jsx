import { Link } from 'react-router-dom';
import { api } from '../api/index.js';
import { usePrefs } from '../app/prefs.jsx';
import { useSession } from '../app/session.jsx';
import { useAction } from '../app/toast.jsx';
import { Wing } from '../feathers/Feathers.jsx';
import { Bar, Button, Card, cx, H2, Icon, Menu, IconButton, Meta, Tag } from '../ui/index.jsx';

export const isWorking = (m) => m.status === 'uploaded' || m.status === 'transcribing';
export function MeetingStatus({ meeting: m }) {
  const { t } = usePrefs();
  if (m.status === 'failed') return <Tag kind="danger">{t('stFailed')}</Tag>;
  if (m.status === 'transcribing') return <Tag>{t('stWorking')}</Tag>;
  if (m.status === 'uploaded') return <Tag>{t('stUploaded')}</Tag>;
  return <Tag kind="success">{t('stReady')}</Tag>;
}
export const minutes = (s) => (s ? Math.max(1, Math.round(s / 60)) : 0);

const Fact = ({ icon, warn, children }) => (
  <span className={cx('inline-flex items-center gap-1', warn && 'font-semibold text-warning')}>
    <Icon name={icon} size={16} accent="currentColor" />
    {children}
  </span>
);

export default function MeetingCard({ meeting: m, onChange, onEdit, onDelete }) {
  const { t, date, count } = usePrefs();
  const [run, busy] = useAction();
  const { mayOn } = useSession();
  const edit = mayOn('meetings.edit', m);
  const remove = mayOn('meetings.delete', m);
  return (
    <Card as="article" className="relative flex flex-col gap-3 sm:p-5">
      <Wing />
      <div className="flex items-center gap-2">
        <MeetingStatus meeting={m} />
        <span className="ms-auto text-sm/[22px] text-muted">{date(m.created_at)}</span>
        {onEdit && (edit || remove) && (
          <div className="z-1 -me-3 -my-2">
            <Menu
              items={[
                edit && { label: t('editDetails'), icon: 'edit', onClick: () => onEdit(m) },
                remove && { label: t('deleteMeeting'), icon: 'bin', danger: true, onClick: () => onDelete(m) },
              ].filter(Boolean)}
              trigger={(p) => <IconButton icon="dots" label={t('moreFor', { name: m.title })} {...p} />}
            />
          </div>
        )}
      </div>
      <div>
        <H2>
          <Link
            to={`/meetings/${m.id}`}
            className="text-inherit no-underline after:absolute after:inset-0 after:rounded-lg hover:underline"
          >
            <bdi>{m.title}</bdi>
          </Link>
        </H2>
        <Meta parts={[m.duration && count('minute', minutes(m.duration)), m.speakers > 0 && count('speaker', m.speakers)]} />
      </div>
      {isWorking(m) && (
        <div className="flex flex-col gap-2">
          <Bar value={m.progress_total ? (m.progress_done / m.progress_total) * 100 : 0} label={t('progress')} />
          {m.progress_total > 0 && (
            <span className="text-sm/[22px] text-muted">{t('partsDone', { done: m.progress_done, total: m.progress_total })}</span>
          )}
        </div>
      )}
      {m.status === 'failed' && (
        <>
          <p className="text-muted">{t('failedShort')}</p>
          <Button
            className="z-1 mt-auto self-start"
            busy={!!busy}
            onClick={() =>
              run(async () => {
                await api.retryMeeting(m.id);
                await onChange?.();
              })
            }
          >
            {t('tryAgain')}
          </Button>
        </>
      )}
      {m.status === 'transcribed' && (
        <>
          <p dir="auto" className="line-clamp-2 text-muted">
            {m.summary_excerpt || t('noSummaryYet')}
          </p>
          {m.has_summary && (
            <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 text-sm/[22px] text-muted">
              <Fact icon="tasks">{count('openTask', m.open_action_items)}</Fact>
              <Fact icon="check">{count('decision', m.decisions)}</Fact>
              {m.unclear > 0 && (
                <Fact icon="warn" warn>
                  {t('toClarify', { n: m.unclear })}
                </Fact>
              )}
            </div>
          )}
        </>
      )}
    </Card>
  );
}
