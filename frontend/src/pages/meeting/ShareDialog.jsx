import { useState } from 'react';
import { api } from '../../api/index.js';
import { useLoad } from '../../app/hooks.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useAction, useToast } from '../../app/toast.jsx';
import { Button, Dialog, Load, Meta, Select, Switch } from '../../ui/index.jsx';

const link = (token) => `${location.origin}/share/${token}`;

export default function ShareDialog({ meeting: m, onClose }) {
  const { t, date } = usePrefs();
  const toast = useToast();
  const [run, busy] = useAction();
  const load = useLoad(() => api.shares(m.id));
  const [days, setDays] = useState('7');
  const [transcript, setTranscript] = useState(false);
  const copy = async (token) => {
    try {
      await navigator.clipboard.writeText(link(token));
      toast.done(t('linkCopied'));
    } catch {
      toast.fail(new Error(t('copyFailed')));
    }
  };
  return (
    <Dialog
      wide
      title={t('shareMeeting')}
      intro={t('shareText')}
      onClose={onClose}
      onSubmit={() =>
        run(async () => {
          const s = await api.addShare(m.id, { days: days ? +days : null, include_transcript: transcript });
          await load.reload(true);
          await copy(s.token);
        })
      }
      footer={
        <>
          <Button onClick={onClose}>{t('close')}</Button>
          <Button type="submit" kind="main" busy={busy === 'on'}>
            {t('makeLink')}
          </Button>
        </>
      }
    >
      <Select
        label={t('linkEnds')}
        value={days}
        onChange={(e) => setDays(e.target.value)}
        options={[
          ['1', t('after1')],
          ['7', t('after7')],
          ['30', t('after30')],
          ['', t('never')],
        ]}
      />
      <Switch
        label={t('includeTranscript')}
        help={t('includeTranscriptText')}
        checked={transcript}
        onChange={(e) => setTranscript(e.target.checked)}
      />
      <Load load={load} rows={1} isEmpty={(x) => !x.length} empty={<p className="text-sm text-muted">{t('noLinks')}</p>}>
        {(x) => (
          <ul>
            {x.map((s) => (
              <li key={s.token} className="flex flex-wrap items-center gap-2 border-t border-line py-3">
                <div className="min-w-0 flex-1 basis-56">
                  <p dir="ltr" className="truncate text-start text-sm font-semibold">
                    {link(s.token)}
                  </p>
                  <Meta
                    parts={[
                      s.expires_at ? t('endsOn', { date: date(s.expires_at) }) : t('noEnd'),
                      t(s.include_transcript ? 'withTranscript' : 'summaryOnly'),
                    ]}
                  />
                </div>
                <Button icon="copy" onClick={() => copy(s.token)}>
                  {t('copy')}
                </Button>
                <Button
                  kind="danger"
                  busy={busy === s.token}
                  onClick={() =>
                    run(
                      async () => {
                        await api.removeShare(s.token);
                        await load.reload(true);
                      },
                      t('linkStopped'),
                      s.token,
                    )
                  }
                >
                  {t('stopLink')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Load>
    </Dialog>
  );
}
