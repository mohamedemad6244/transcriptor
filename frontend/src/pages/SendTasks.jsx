import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/index.js';
import { orElse, useLoad } from '../app/hooks.js';
import { readDue } from '../app/insight.js';
import { asDate, isoDate, usePrefs } from '../app/prefs.jsx';
import { Flock } from '../feathers/Feathers.jsx';
import { Button, Card, Checkbox, Input, Load, Page, Problem, Select, StateCard, Tag, TextArea } from '../ui/index.jsx';

// Review tasks from one or more meetings, then create them in Odoo. Nothing is sent before the last button.
export default function SendTasks() {
  const { t } = usePrefs();
  const [params] = useSearchParams();
  const wanted = useMemo(() => params.getAll('t').map((x) => x.split('~')), [params]);
  const load = useLoad(async () => {
    const ids = [...new Set(wanted.map(([m]) => m))];
    const [meetings, odooProjects, people, projects] = await Promise.all([
      Promise.all(ids.map((m) => api.meeting(m))),
      api.odooProjects(),
      api.odooUsers(),
      orElse(api.projects(), []),
    ]);
    const rows = wanted.flatMap(([mid, tid]) => {
      const m = meetings.find((x) => x.id === mid);
      const found = m?.summary?.action_items.find((x) => x.id === tid);
      const task = found && { ...found, ...readDue(found.due, m.created_at) };
      const day = task && asDate(task.due);
      if (!task || m.assignments?.some((a) => a.task_id === tid)) return [];
      return [
        {
          meeting: m.id,
          meetingTitle: m.title,
          id: tid,
          task: task.task,
          who: task.odoo_user_id ? String(task.odoo_user_id) : '',
          owner: task.owner ?? '',
          // A date we worked out from the words is filled in only when it is still ahead.
          due: day && (!task.said || +day >= new Date().setHours(0, 0, 0, 0)) ? isoDate(day) : '',
          said: task.said,
          on: true,
          text: null,
        },
      ];
    });
    const linked = projects.find((p) => p.id === meetings[0]?.project_id)?.odoo_project_id;
    return { rows, odooProjects, people, project: odooProjects.some((p) => p.id === linked) ? String(linked) : '' };
  }, [wanted]);
  return (
    <Page narrow title={t('sendTitle')} intro={t('sendIntro')}>
      {load.data === undefined && load.error && load.error.status !== 403 ? (
        <StateCard
          tone="danger"
          title={t('odooProblem')}
          text={t('odooProblemText')}
          detail={load.error.message}
          actions={
            <>
              <Button kind="main" onClick={load.reload}>
                {t('tryAgain')}
              </Button>
              <Button to="/settings/odoo">{t('odooSettings')}</Button>
            </>
          }
        />
      ) : (
        <Load
          load={load}
          isEmpty={(d) => !d.rows.length}
          empty={
            <StateCard
              icon="tasks"
              title={t('nothingToSend')}
              text={t('nothingToSendText')}
              actions={<Button to="/tasks">{t('navTasks')}</Button>}
            />
          }
        >
          {(d) => <Review key={wanted.join()} data={d} />}
        </Load>
      )}
    </Page>
  );
}

function Review({ data }) {
  const { t, count } = usePrefs();
  const go = useNavigate();
  const [rows, setRows] = useState(data.rows);
  const [project, setProject] = useState(data.project);
  const [open, setOpen] = useState(data.rows[0].id);
  const [drafts, setDrafts] = useState('writing');
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false);
  const [result, setResult] = useState(null);
  const set = (id, next) => setRows((x) => x.map((r) => (r.id === id ? { ...r, ...next } : r)));

  useEffect(() => {
    let here = true;
    const ids = [...new Set(data.rows.map((r) => r.meeting))];
    Promise.all(
      ids.map((m) =>
        api.taskDrafts(
          m,
          data.rows.filter((r) => r.meeting === m).map((r) => r.id),
        ),
      ),
    )
      .then((all) => {
        if (!here) return;
        // A description the person already started typing is kept.
        setRows((x) =>
          x.map((r) => ({
            ...r,
            text: r.text ?? all.flat().find((y) => (y.task_id ? y.task_id === r.id : y.task === r.task))?.markdown ?? '',
          })),
        );
        setDrafts('ready');
      })
      .catch(() => here && (setDrafts('failed'), setRows((x) => x.map((r) => ({ ...r, text: r.text ?? '' })))));
    return () => {
      here = false;
    };
  }, [data]);

  const chosen = rows.filter((r) => r.on);
  const incomplete = chosen.filter((r) => !r.who || !r.due).length;
  const send = async (list) => {
    setAsked(true);
    if (!project) return document.getElementById('odoo-project')?.querySelector('button').focus();
    setBusy(true);
    const results = [];
    for (const m of new Set(list.map((r) => r.meeting))) {
      const mine = list.filter((r) => r.meeting === m);
      const items = mine.map((r) => ({
        task_id: r.id,
        task: r.task,
        description: r.text ?? '',
        odoo_user_id: r.who ? +r.who : null,
        assignee_name: data.people.find((p) => String(p.id) === r.who)?.name ?? '',
        due: r.due || null,
      }));
      try {
        const answer = await api.sendTasks(m, +project, items);
        results.push(
          ...mine.map((r, i) => ({
            row: r,
            ...(answer.send_results?.find((x) => x.task_id === r.id) ?? answer.send_results?.[i] ?? { ok: true }),
          })),
        );
      } catch (error) {
        results.push(...mine.map((row) => ({ row, ok: false, error: error.status ? error.message : t('offline'), whole: error })));
      }
    }
    setResult((old) => [...(old?.filter((x) => x.ok) ?? []), ...results]);
    setBusy(false);
  };

  if (result) {
    const failed = result.filter((r) => !r.ok);
    const sent = result.length - failed.length;
    const back = new Set(rows.map((r) => r.meeting)).size === 1 ? `/meetings/${rows[0].meeting}` : '/tasks';
    const again = () => {
      setRows(failed.map((r) => rows.find((x) => x.id === r.row.id)));
      setOpen(failed[0].row.id);
      setResult(null);
    };
    if (failed.length && failed.every((r) => r.whole?.status === 403)) return <Problem error={failed[0].whole} />;
    if (!failed.length) {
      const url = result.length === 1 && /^https?:\/\//.test(result[0].odoo_task_url ?? '') ? result[0].odoo_task_url : '';
      return (
        <StateCard
          top={<Flock scene="done" />}
          tone="check"
          icon="check"
          title={count('sentAll', sent)}
          text={t('sentText')}
          actions={
            <>
              {url && (
                <Button kind="main" href={url} target="_blank" rel="noreferrer">
                  {t('openInOdoo')}
                </Button>
              )}
              <Button kind={url ? 'outline' : 'main'} onClick={() => go(back)}>
                {t('back')}
              </Button>
            </>
          }
        />
      );
    }
    return (
      <StateCard
        tone={sent ? 'warn' : 'danger'}
        title={sent ? t('sentSome', { n: sent, total: result.length }) : t('sentNone')}
        text={t(sent ? 'sentSomeText' : 'sentNoneText')}
        actions={
          <>
            <Button kind="main" busy={busy} onClick={() => send(failed.map((r) => r.row))}>
              {t('sendFailedAgain')}
            </Button>
            <Button onClick={again}>{t('changeThem')}</Button>
          </>
        }
      >
        <ul className="w-full">
          {result.map((r) => (
            <li key={r.row.id} className="flex items-start justify-between gap-3 border-t border-line py-2">
              <span className="min-w-0">
                <span dir="auto" className="block">
                  {r.row.task}
                </span>
                {!r.ok && (
                  <span dir="auto" className="block text-sm/[22px] text-danger">
                    {r.error}
                  </span>
                )}
              </span>
              <Tag kind={r.ok ? 'success' : 'danger'}>{t(r.ok ? 'sent' : 'notSentTag')}</Tag>
            </li>
          ))}
        </ul>
      </StateCard>
    );
  }

  const many = new Set(rows.map((r) => r.meeting)).size > 1;
  return (
    <>
      <div id="odoo-project">
        <Select
          label={t('odooProject')}
          value={project}
          error={asked && !project ? t('needOdooProject') : ''}
          onChange={(e) => setProject(e.target.value)}
          options={[['', t('chooseOdooProject')], ...data.odooProjects.map((p) => [p.id, p.name])]}
        />
      </div>
      <ul className="flex flex-col gap-4">
        {rows.map((r) => (
          <Card as="li" key={r.id} className="flex flex-col gap-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-3">
              <Checkbox
                className="flex-1 basis-60 font-semibold"
                checked={r.on}
                onChange={(e) => set(r.id, { on: e.target.checked })}
                label={
                  <>
                    <bdi>{r.task}</bdi>
                    {many && (
                      <span className="block text-sm/[22px] font-normal text-muted">
                        <bdi>{r.meetingTitle}</bdi>
                      </span>
                    )}
                  </>
                }
              />
              {(!r.who || !r.due) && (
                <Tag kind="warning" icon="warn">
                  {t('incompleteTag')}
                </Tag>
              )}
              <Button kind="quiet" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? '' : r.id)}>
                {t(open === r.id ? 'hideText' : 'showText')}
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label={t('ownerInOdoo')}
                missing={!r.who}
                value={r.who}
                onChange={(e) => set(r.id, { who: e.target.value })}
                options={[['', t('chooseOwner')], ...data.people.map((p) => [String(p.id), p.name])]}
                help={!r.who && r.owner ? t('saidInMeeting', { text: r.owner }) : ''}
              />
              <Input
                type="date"
                label={t('dueDate')}
                value={r.due}
                onChange={(e) => set(r.id, { due: e.target.value })}
                inputClass={r.due ? '' : 'border-2! border-amber! text-warning'}
                help={r.said ? t('saidInMeeting', { text: r.said }) : ''}
              />
            </div>
            {open === r.id && (
              <TextArea
                label={t('description')}
                rows={5}
                dir="auto"
                value={r.text ?? ''}
                placeholder={drafts === 'writing' ? t('writingText') : ''}
                onChange={(e) => set(r.id, { text: e.target.value })}
                help={t(drafts === 'failed' ? 'textFailed' : drafts === 'writing' ? 'writingText' : 'textHelp')}
              />
            )}
          </Card>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <span className="flex-1 basis-56 text-muted">{incomplete > 0 && `${count('incomplete', incomplete)} ${t('completeLater')}`}</span>
        <Button onClick={() => go(-1)}>{t('back')}</Button>
        <Button kind="main" icon="send" busy={busy} disabled={!chosen.length} onClick={() => send(chosen)}>
          {count('sendTasks', chosen.length)}
        </Button>
      </div>
    </>
  );
}
