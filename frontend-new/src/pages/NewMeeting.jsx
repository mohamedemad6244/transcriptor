import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/index.js';
import { orElse, useLoad } from '../app/hooks.js';
import { usePrefs } from '../app/prefs.jsx';
import { useAction } from '../app/toast.jsx';
import { Bar, Button, Card, Checkbox, cx, H2, Icon, Load, Meta, Page, Select, StateCard, Switch, Tag, TextArea } from '../ui/index.jsx';

const MEDIA = /\.(m4a|mp3|wav|ogg|oga|opus|flac|aac|wma|amr|mp4|m4v|mov|webm|mkv|avi)$/i;

export default function NewMeeting() {
  const { t, number } = usePrefs();
  const go = useNavigate();
  const [params] = useSearchParams();
  const [run, busy] = useAction();
  const [from, setFrom] = useState('device');
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [over, setOver] = useState(false);
  const [picked, setPicked] = useState({ provider: '', ids: [] });
  const [f, setF] = useState({ context: '', project: params.get('project') ?? '', department: '', speakers: true });
  const [sending, setSending] = useState(null); // { percent, stop } or { percent, error }
  const input = useRef(null);
  const projects = useLoad(() => orElse(api.projects(), []));
  const departments = useLoad(() => orElse(api.departments(), []));

  // Leaving during an upload would lose it, so the browser asks first.
  const uploading = sending && !sending.error;
  useEffect(() => {
    if (!uploading) return;
    const warn = (e) => e.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [uploading]);

  const choose = (x) => {
    if (!x) return;
    const good = /^(audio|video)\//.test(x.type) || MEDIA.test(x.name);
    setFileError(good ? '' : t('notMedia'));
    setFile(good ? x : null);
  };
  const send = async () => {
    const job = api.uploadMeeting(
      { file, context: f.context, project_id: f.project, department_id: f.department, diarize: f.speakers ? 'true' : 'false' },
      (percent) => setSending((s) => ({ ...s, percent })),
    );
    setSending({ percent: 0, stop: job.stop });
    try {
      const m = await job.done;
      setSending(null);
      go(`/meetings/${m.id}`);
    } catch (error) {
      setSending(error.status === -1 ? null : (s) => ({ percent: s?.percent ?? 0, error }));
    }
  };
  const importFiles = () =>
    run(
      async () => {
        const body = (file_id) => ({
          file_id,
          context: f.context,
          project_id: f.project ? +f.project : null,
          department_id: f.department ? +f.department : null,
          diarize: f.speakers,
          insights: true,
        });
        if (picked.ids.length === 1) {
          const m = await api.importFile(picked.provider, body(picked.ids[0]));
          const id = m?.meeting_id ?? m?.meeting?.id ?? m?.id;
          go(id ? `/meetings/${id}` : '/meetings');
        } else {
          for (const x of picked.ids) await api.queueImport(picked.provider, body(x));
          go('/meetings');
        }
      },
      picked.ids.length > 1 ? t('importStarted') : '',
    );

  if (sending)
    return (
      <Page narrow title={t('newMeeting')}>
        {sending.error ? (
          <StateCard
            tone="warn"
            title={t('uploadStopped')}
            text={t('uploadStoppedText', { n: sending.percent })}
            detail={sending.error.status ? sending.error.message : ''}
            actions={
              <>
                <Button kind="main" onClick={send}>
                  {t('uploadAgain')}
                </Button>
                <Button
                  onClick={() => {
                    setSending(null);
                    setFile(null);
                  }}
                >
                  {t('otherFile')}
                </Button>
              </>
            }
          >
            <div className="w-full">
              <Bar value={sending.percent} label={t('progress')} />
            </div>
          </StateCard>
        ) : (
          <Card className="flex flex-col gap-4">
            <H2>{t('uploading')}</H2>
            <Bar thick value={sending.percent} label={t('progress')} />
            <p>
              <bdi>{file.name}</bdi> · {number(sending.percent)}%
            </p>
            <p className="text-sm text-muted">{t('stayHere')}</p>
            <Button className="self-start" onClick={sending.stop}>
              {t('stopUpload')}
            </Button>
          </Card>
        )}
      </Page>
    );

  const Choice = ({ id, icon, title, text }) => (
    <label className="relative cursor-pointer">
      <input type="radio" name="from" checked={from === id} onChange={() => setFrom(id)} className="peer sr-only" />
      <span
        className={cx(
          'flex h-full items-center gap-3 rounded-lg border-2 p-4 outline-offset-2 outline-focus peer-focus-visible:outline-2',
          from === id ? 'border-action bg-selected' : 'border-line bg-card',
        )}
      >
        <Icon name={icon} size={24} className="text-link" />
        <span>
          <b className="block">{title}</b>
          <span className="block text-sm/[22px] text-muted">{text}</span>
        </span>
      </span>
    </label>
  );
  const ready = from === 'device' ? !!file : picked.ids.length > 0;

  return (
    <Page narrow title={t('newMeeting')}>
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="sr-only">{t('whereFrom')}</legend>
        {Choice({ id: 'device', icon: 'upload', title: t('fromDevice'), text: t('fromDeviceText') })}
        {Choice({ id: 'app', icon: 'apps', title: t('fromApp'), text: t('fromAppText') })}
      </fieldset>

      {from === 'device' ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            choose(e.dataTransfer.files[0]);
          }}
          className={cx(
            'flex flex-col items-center gap-2 rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors duration-100',
            over ? 'border-action bg-selected' : 'border-line-strong bg-card',
          )}
        >
          <Icon name={file ? 'check' : 'upload'} size={40} className="text-link" />
          {file ? (
            <H2 className="max-w-full break-words">
              <bdi>{file.name}</bdi>
            </H2>
          ) : (
            <H2>{t('dropHere')}</H2>
          )}
          <span className="text-sm text-muted">
            {file ? t('megabytes', { n: number(Math.max(0.1, Math.round(file.size / 1e5) / 10)) }) : t('audioOrVideo')}
          </span>
          <input
            ref={input}
            type="file"
            accept="audio/*,video/*"
            className="sr-only"
            tabIndex={-1}
            aria-label={t('chooseFile')}
            onChange={(e) => choose(e.target.files[0])}
          />
          <Button onClick={() => input.current.click()}>{t(file ? 'otherFile' : 'chooseFile')}</Button>
          {fileError && (
            <p role="alert" className="text-danger">
              {fileError}
            </p>
          )}
        </div>
      ) : (
        <FromApp picked={picked} setPicked={setPicked} />
      )}

      <Card className="flex flex-col gap-5">
        <TextArea
          label={t('topic')}
          optional
          help={t('topicHelp')}
          rows={2}
          dir="auto"
          value={f.context}
          onChange={(e) => setF({ ...f, context: e.target.value })}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <Select
            label={t('project')}
            optional
            value={f.project}
            onChange={(e) => setF({ ...f, project: e.target.value })}
            options={[['', t('noProject')], ...(projects.data ?? []).map((p) => [p.id, p.name])]}
          />
          <Select
            label={t('department')}
            optional
            value={f.department}
            onChange={(e) => setF({ ...f, department: e.target.value })}
            options={[['', t('noDepartment')], ...(departments.data ?? []).map((d) => [d.id, d.name])]}
          />
        </div>
        <Switch
          label={t('findSpeakers')}
          help={t('findSpeakersText')}
          checked={f.speakers}
          onChange={(e) => setF({ ...f, speakers: e.target.checked })}
        />
      </Card>
      <div className="flex flex-wrap justify-end gap-3">
        <Button to="/meetings">{t('cancel')}</Button>
        <Button kind="main" disabled={!ready} busy={!!busy} onClick={from === 'device' ? send : importFiles}>
          {t(from === 'device' ? 'uploadAndStart' : 'importAndStart')}
        </Button>
      </div>
    </Page>
  );
}

function FromApp({ picked, setPicked }) {
  const { t } = usePrefs();
  const apps = useLoad(() => api.platforms().then((x) => x.filter((p) => p.connected)));
  const provider = picked.provider || apps.data?.[0]?.provider || '';
  return (
    <Load
      load={apps}
      rows={1}
      isEmpty={(x) => !x.length}
      empty={
        <StateCard
          icon="apps"
          title={t('noApps')}
          text={t('noAppsText')}
          actions={
            <Button kind="main" to="/settings/apps">
              {t('connectApp')}
            </Button>
          }
        />
      }
    >
      {(x) => (
        <Card className="flex flex-col gap-4">
          {x.length > 1 && (
            <Select
              label={t('app')}
              value={provider}
              onChange={(e) => setPicked({ provider: e.target.value, ids: [] })}
              options={x.map((p) => [p.provider, p.name])}
            />
          )}
          <Files
            key={provider}
            provider={provider}
            name={x.find((p) => p.provider === provider)?.name}
            ids={picked.ids}
            onPick={(ids) => setPicked({ provider, ids })}
          />
        </Card>
      )}
    </Load>
  );
}
function Files({ provider, name, ids, onPick }) {
  const { t, date, number } = usePrefs();
  const load = useLoad(() => api.platformFiles(provider));
  return (
    <>
      <H2>{t('recordingsIn', { name })}</H2>
      <Load load={load} rows={2} isEmpty={(x) => !x.length} empty={<p className="text-muted">{t('noRecordings')}</p>}>
        {(x) => (
          <ul className="flex max-h-80 flex-col overflow-y-auto">
            {x.map((r) => (
              <li key={r.id} className="flex items-center gap-3 border-t border-line py-1">
                <Checkbox
                  className="flex-1"
                  checked={ids.includes(r.id)}
                  onChange={(e) => onPick(e.target.checked ? [...ids, r.id] : ids.filter((i) => i !== r.id))}
                  label={
                    <>
                      <bdi className="font-semibold">{r.name}</bdi>
                      <Meta parts={[date(r.at), r.bytes && t('megabytes', { n: number(Math.round(r.bytes / 1e6)) })]} />
                    </>
                  }
                />
                {r.imported && <Tag>{t('importedBefore')}</Tag>}
              </li>
            ))}
          </ul>
        )}
      </Load>
    </>
  );
}
