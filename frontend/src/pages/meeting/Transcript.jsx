import { useEffect, useRef, useState } from 'react';
import { api } from '../../api/index.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useSession } from '../../app/session.jsx';
import { useAction } from '../../app/toast.jsx';
import { Avatar, Button, cx, Dialog, H2, IconButton, Input, Menu, Notice, Segmented, TextArea } from '../../ui/index.jsx';
import { clock, Moment } from './parts.jsx';

export default function Transcript({ meeting: m, setMeeting, play, at, title }) {
  const { t } = usePrefs();
  const [lang, setLang] = useState('ar');
  const [editing, setEditing] = useState(-1);
  const [renaming, setRenaming] = useState('');
  const [term, setTerm] = useState(null);
  const edit = useSession().mayOn('transcript.edit', m);
  const [run, busy] = useAction();
  const box = useRef(null);
  const english = lang === 'en';
  const lines = english ? (m.segments_en ?? []) : m.segments;
  const now = at > 0 ? lines.findLastIndex((s) => s.start <= at) : -1;

  // Follows the recording, but only inside this panel, so the page itself does not jump.
  useEffect(() => {
    const line = box.current?.querySelector('[aria-current=true]');
    if (!line || editing >= 0 || box.current.scrollHeight <= box.current.clientHeight) return;
    box.current.scrollTo({
      top: line.offsetTop - box.current.clientHeight / 3,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }, [now, editing]);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-3">
        {title ? <H2>{t('tabTranscript')}</H2> : <span />}
        <Segmented
          label={t('transcriptLanguage')}
          value={lang}
          onChange={setLang}
          items={[
            ['ar', t('original')],
            ['en', 'English'],
          ]}
        />
      </div>
      <div ref={box} tabIndex={0} aria-label={t('tabTranscript')} className="relative flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        {english && !lines.length && <Translate meeting={m} setMeeting={setMeeting} />}
        {!english && !lines.length && <p className="p-3 text-muted">{t('noTranscript')}</p>}
        {lines.map((s, i) => (
          <div
            key={i}
            aria-current={i === now ? 'true' : undefined}
            className={cx('group flex gap-3 rounded-md p-2 sm:p-3', i === now && 'bg-selected')}
          >
            <Avatar name={s.speaker} className={i === now ? 'bg-card' : undefined} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-3">
                {s.speaker && (
                  <button
                    type="button"
                    onClick={() => edit && setRenaming(s.speaker)}
                    title={edit ? t('renameSpeaker') : undefined}
                    className="h-7 cursor-pointer rounded-sm text-sm font-semibold hover:underline"
                  >
                    <bdi>{s.speaker}</bdi>
                  </button>
                )}
                <Moment time={clock(s.start)} onPlay={() => play(s.start)} />
                {s.edited && !english && (
                  <span className="text-sm text-muted" title={s.raw ? t('wasWritten', { text: s.raw }) : undefined}>
                    {t('edited')}
                  </span>
                )}
              </div>
              {editing === i ? (
                <form
                  className="mt-1 flex flex-col gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const text = new FormData(e.currentTarget).get('text').trim();
                    if (text && (await run(async () => setMeeting(await api.updateLine(m.id, i, text)), t('saved')))) setEditing(-1);
                  }}
                >
                  <TextArea
                    hideLabel
                    label={t('editLine')}
                    name="text"
                    rows={3}
                    dir="auto"
                    defaultValue={s.text}
                    autoFocus
                    onKeyDown={(e) => e.key === 'Escape' && setEditing(-1)}
                  />
                  <div className="flex gap-2">
                    <Button type="submit" kind="main" busy={!!busy}>
                      {t('save')}
                    </Button>
                    <Button onClick={() => setEditing(-1)}>{t('cancel')}</Button>
                  </div>
                </form>
              ) : (
                <p dir={english ? 'ltr' : 'auto'}>{s.text}</p>
              )}
            </div>
            {edit && !english && editing !== i && (
              <Menu
                items={[
                  { label: t('editLine'), icon: 'edit', onClick: () => setEditing(i) },
                  { label: t('renameSpeaker'), icon: 'team', onClick: () => setRenaming(s.speaker) },
                  { label: t('teachTerm'), icon: 'plus', onClick: () => setTerm('') },
                ].filter((x) => x.icon !== 'team' || s.speaker)}
                trigger={(p) => <IconButton icon="edit" label={t('lineMenu', { time: clock(s.start) })} className="-my-1" {...p} />}
              />
            )}
          </div>
        ))}
      </div>
      {renaming && (
        <Rename
          meeting={m}
          name={renaming}
          onClose={() => setRenaming('')}
          onDone={(x) => {
            setMeeting(x);
            setRenaming('');
          }}
        />
      )}
      {term !== null && (
        <Dialog
          title={t('teachTerm')}
          intro={t('teachTermText')}
          onClose={() => setTerm(null)}
          onSubmit={async () => term.trim() && (await run(() => api.addTerm(term.trim()), t('termAdded'))) && setTerm(null)}
          footer={
            <>
              <Button onClick={() => setTerm(null)}>{t('cancel')}</Button>
              <Button type="submit" kind="main" busy={!!busy} disabled={!term.trim()}>
                {t('add')}
              </Button>
            </>
          }
        >
          <Input label={t('term')} value={term} onChange={(e) => setTerm(e.target.value)} dir="auto" autoFocus />
        </Dialog>
      )}
    </>
  );
}

function Translate({ meeting: m, setMeeting }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const may = useSession().mayOn('transcript.edit', m);
  if (m.translate_status === 'translating')
    return (
      <p role="status" className="p-3 text-muted">
        {t('translating')}
      </p>
    );
  return (
    <div className="flex flex-col items-start gap-3 p-3">
      {m.translate_status === 'failed' && (
        <Notice kind="danger" title={t('translateFailed')}>
          {m.translate_error}
        </Notice>
      )}
      <p className="text-muted">{t('notTranslated')}</p>
      {may && (
        <Button kind="main" busy={!!busy} onClick={() => run(async () => setMeeting(await api.translate(m.id)))}>
          {t('translate')}
        </Button>
      )}
    </div>
  );
}

function Rename({ meeting: m, name, onClose, onDone }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const [value, setValue] = useState(/^(متحدث|speaker)\s*\d*$/i.test(name) ? '' : name);
  const ok = value.trim() && value.trim() !== name;
  return (
    <Dialog
      title={t('renameSpeaker')}
      intro={t('renameSpeakerText', { name })}
      onClose={onClose}
      onSubmit={() => ok && run(async () => onDone(await api.renameSpeakers(m.id, { [name]: value.trim() })), t('saved'))}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" kind="main" busy={!!busy} disabled={!ok}>
            {t('save')}
          </Button>
        </>
      }
    >
      <Input label={t('name')} value={value} onChange={(e) => setValue(e.target.value)} dir="auto" autoFocus />
    </Dialog>
  );
}
