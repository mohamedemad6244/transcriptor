import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/index.js';
import { orElse, useLoad } from '../app/hooks.js';
import { usePrefs } from '../app/prefs.jsx';
import { Bar, Button, Card, cx, H2, Icon, Page, Select, StateCard, Switch, TextArea } from '../ui/index.jsx';

const MEDIA = /\.(m4a|mp3|wav|ogg|oga|opus|flac|aac|wma|amr|mp4|m4v|mov|webm|mkv|avi)$/i;

export default function NewMeeting() {
  const { t, number } = usePrefs();
  const go = useNavigate();
  const [params] = useSearchParams();
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [over, setOver] = useState(false);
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

  return (
    <Page narrow title={t('newMeeting')}>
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
        <Button kind="main" disabled={!file} onClick={send}>
          {t('uploadAndStart')}
        </Button>
      </div>
    </Page>
  );
}
