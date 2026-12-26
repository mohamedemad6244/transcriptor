import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/index.js';
import { orElse, useLoad } from '../../app/hooks.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useSession } from '../../app/session.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, Checkbox, Confirm, Dialog, Input, Load, Meta, Select, Switch, Tabs } from '../../ui/index.jsx';
import { isPaused } from './People.jsx';
import SignInDetails from './SignInDetails.jsx';

// The three values of `action` in POST /auth/users/{user_id}/status (backend: auth_controller.set_status).
const HOLD = 'hold'; // cannot sign in until a date
const BLOCK = 'block'; // cannot sign in until someone starts the account again
const ACTIVATE = 'activate'; // ends a hold or a block

export default function Person({ person: p, roles, departments, onClose, onChange }) {
  const { t } = usePrefs();
  const [tab, setTab] = useState('work');
  const [run, busy] = useAction();
  const [open, setOpen] = useState(null);
  const { can } = useSession();
  const odoo = useLoad(() => (can('sendToOdoo') ? orElse(api.odooUsers(), []) : []));
  const u = p.account;
  const [f, setF] = useState({
    role: String(p.role_id ?? ''),
    departments: p.departments,
    sees_all: p.sees_all,
    name: u?.display_name ?? p.name,
    odoo: String(u?.odoo_user_id ?? ''),
  });

  const saveWork = () =>
    run(async () => {
      await api.updateMember(p.id, {
        ...(f.role && { role_id: +f.role }),
        departments: f.departments.map((d) => ({ id: d.id, is_head: d.is_head })),
        sees_all: f.sees_all,
      });
      await onChange();
    }, t('saved'));
  const saveAccount = () =>
    run(async () => {
      const linked = (odoo.data ?? []).find((x) => String(x.id) === f.odoo);
      await api.updateUser(p.id, {
        display_name: f.name.trim(),
        ...(linked ? { odoo_user_id: linked.id, odoo_user_name: linked.name } : !f.odoo && { clear_odoo_user: true }),
      });
      await onChange();
    }, t('saved'));

  if (open?.password)
    return (
      <SignInDetails
        user={open.password}
        onClose={() => {
          setOpen(null);
          onChange();
        }}
      />
    );
  if (open?.confirm) return <Confirm {...open.confirm} onClose={() => setOpen(null)} />;
  if (open === 'pause' || open === 'block')
    return (
      <Status
        action={open === 'pause' ? HOLD : BLOCK}
        person={p}
        onClose={() => setOpen(null)}
        onDone={async () => {
          await onChange();
          setOpen(null);
        }}
      />
    );

  return (
    <Dialog
      wide
      title={<bdi>{p.name}</bdi>}
      intro={<span dir="ltr">@{p.username}</span>}
      onClose={onClose}
      onSubmit={tab === 'work' ? saveWork : tab === 'account' ? saveAccount : undefined}
      footer={
        <>
          <Button onClick={onClose}>{t('close')}</Button>
          {tab !== 'history' && (
            <Button type="submit" kind="main" busy={busy === 'on'} disabled={tab === 'account' && !f.name.trim()}>
              {t('save')}
            </Button>
          )}
        </>
      }
    >
      <Tabs
        label={p.name}
        value={tab}
        onChange={setTab}
        items={[
          ['work', t('roleAndTeams')],
          ...(u
            ? [
                ['account', t('account')],
                ['history', t('history')],
              ]
            : []),
        ]}
      />
      {tab === 'work' && (
        <>
          <Select
            label={t('role')}
            value={f.role}
            onChange={(e) => setF({ ...f, role: e.target.value })}
            options={[...(f.role ? [] : [['', p.role_name || t('chooseRole')]]), ...roles.map((r) => [String(r.id), r.name])]}
          />
          {departments.length > 0 && (
            <fieldset>
              <legend className="text-sm font-semibold">{t('departments')}</legend>
              {departments.map((d) => {
                const mine = f.departments.find((x) => x.id === d.id);
                return (
                  <div key={d.id} className="flex flex-wrap items-center gap-x-6">
                    <Checkbox
                      className="min-w-44"
                      label={<bdi>{d.name}</bdi>}
                      checked={!!mine}
                      onChange={(e) =>
                        setF({
                          ...f,
                          departments: e.target.checked
                            ? [...f.departments, { id: d.id, is_head: false }]
                            : f.departments.filter((x) => x.id !== d.id),
                        })
                      }
                    />
                    {mine && (
                      <Checkbox
                        label={t('isHead')}
                        checked={mine.is_head}
                        onChange={(e) =>
                          setF({ ...f, departments: f.departments.map((x) => (x.id === d.id ? { ...x, is_head: e.target.checked } : x)) })
                        }
                      />
                    )}
                  </div>
                );
              })}
            </fieldset>
          )}
          <Switch
            label={t('seesAll')}
            help={t('seesAllText')}
            checked={f.sees_all}
            onChange={(e) => setF({ ...f, sees_all: e.target.checked })}
          />
          {!p.is_owner && <RemoveButton person={p} setOpen={setOpen} onClose={onClose} onChange={onChange} />}
        </>
      )}
      {tab === 'account' && (
        <>
          <Input label={t('fullName')} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} dir="auto" />
          <Select
            label={t('odooUser')}
            optional
            help={t('odooUserHelp')}
            value={f.odoo}
            onChange={(e) => setF({ ...f, odoo: e.target.value })}
            options={[
              ['', t('notLinked')],
              ...(f.odoo && !odoo.data?.some((x) => String(x.id) === f.odoo) ? [[f.odoo, u.odoo_user_name || f.odoo]] : []),
              ...(odoo.data ?? []).map((x) => [String(x.id), x.name]),
            ]}
          />
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <Button
              busy={busy === 'reset'}
              onClick={() =>
                setOpen({
                  confirm: {
                    title: t('resetPassword'),
                    text: t('resetPasswordText', { name: p.name }),
                    action: t('resetPassword'),
                    onYes: () => run(async () => setOpen({ password: await api.resetPassword(p.id) }), '', 'reset'),
                  },
                })
              }
            >
              {t('resetPassword')}
            </Button>
            {!p.is_owner && (
              <>
                {isPaused(u) ? (
                  <Button
                    busy={busy === 'resume'}
                    onClick={() =>
                      run(
                        async () => {
                          await api.setUserStatus(p.id, { action: ACTIVATE, until: null, reason: '' });
                          await onChange();
                        },
                        t('saved'),
                        'resume',
                      )
                    }
                  >
                    {t('resume')}
                  </Button>
                ) : (
                  u.is_active && <Button onClick={() => setOpen('pause')}>{t('pauseAccount')}</Button>
                )}
                {u.is_active ? (
                  <Button onClick={() => setOpen('block')}>{t('stopAccount')}</Button>
                ) : (
                  <Button
                    busy={busy === 'active'}
                    onClick={() =>
                      run(
                        async () => {
                          await api.setUserStatus(p.id, { action: ACTIVATE, until: null, reason: '' });
                          await onChange();
                        },
                        t('saved'),
                        'active',
                      )
                    }
                  >
                    {t('startAccount')}
                  </Button>
                )}
                <Button
                  kind="danger"
                  onClick={() =>
                    setOpen({
                      confirm: {
                        danger: true,
                        title: t('deleteAccountAsk'),
                        text: t('deleteAccountText', { name: p.name }),
                        action: t('deleteAccount'),
                        onYes: async () => (await run(() => api.deleteUser(p.id), t('accountDeleted'))) && (await onChange(), onClose()),
                      },
                    })
                  }
                >
                  {t('deleteAccount')}
                </Button>
              </>
            )}
          </div>
        </>
      )}
      {tab === 'history' && <History id={p.id} />}
    </Dialog>
  );
}

function RemoveButton({ person: p, setOpen, onClose, onChange }) {
  const { t } = usePrefs();
  const { user } = useSession();
  const [run] = useAction();
  if (p.id === user.id) return null;
  return (
    <Button
      kind="danger"
      className="self-start"
      onClick={() =>
        setOpen({
          confirm: {
            danger: true,
            title: t('removePersonAsk'),
            text: t('removePersonText', { name: p.name }),
            action: t('removePerson'),
            onYes: async () => (await run(() => api.removeMember(p.id), t('personRemoved'))) && (await onChange(), onClose()),
          },
        })
      }
    >
      {t('removePerson')}
    </Button>
  );
}

// Pause until a date (hold) or stop the account until someone starts it again (block).
function Status({ action, person: p, onClose, onDone }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const [until, setUntil] = useState('');
  const [reason, setReason] = useState('');
  const hold = action === HOLD;
  const ready = !hold || !!until;
  return (
    <Dialog
      title={t(hold ? 'pauseAccount' : 'stopAccount')}
      intro={t(hold ? 'pauseText' : 'stopAccountText', { name: p.name })}
      onClose={onClose}
      onSubmit={async () =>
        ready &&
        (await run(
          () => api.setUserStatus(p.id, { action, until: hold ? new Date(`${until}T23:59:00`).toISOString() : null, reason }),
          t('saved'),
        )) &&
        onDone()
      }
      footer={
        <>
          <Button onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" kind={hold ? 'main' : 'danger'} busy={!!busy} disabled={!ready}>
            {t(hold ? 'pauseAccount' : 'stopAccount')}
          </Button>
        </>
      }
    >
      {hold && <Input type="date" label={t('until')} value={until} onChange={(e) => setUntil(e.target.value)} />}
      <Input label={t('reason')} optional value={reason} onChange={(e) => setReason(e.target.value)} dir="auto" />
    </Dialog>
  );
}

// GET /auth/users/{user_id}/history gives the person's meetings and the tasks from them.
function History({ id }) {
  const { t, date, count, number } = usePrefs();
  const load = useLoad(() => api.userHistory(id));
  return (
    <Load load={load} rows={2} isEmpty={(x) => !x.meetings && !x.given} empty={<p className="text-muted">{t('noHistory')}</p>}>
      {(x) => (
        <>
          <Meta
            parts={[
              count('meeting', x.meetings),
              count('minute', Math.round(x.minutes)),
              t('tasksTotal', { n: number(x.tasks) }),
              t('sentTotal', { n: number(x.sent) }),
              x.given > 0 && t('givenTotal', { n: number(x.given) }),
            ]}
          />
          {x.recent.length > 0 && (
            <>
              <b>{t('latestMeetings')}</b>
              <ul>
                {x.recent.slice(0, 8).map((m) => (
                  <li key={m.id} className="border-t border-line py-3 first:border-0">
                    <Link to={`/meetings/${m.id}`} dir="auto">
                      {m.title}
                    </Link>
                    <Meta parts={[date(m.at)]} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </Load>
  );
}
