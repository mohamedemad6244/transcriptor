import { useState } from 'react';
import { api } from '../../api/index.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useSession } from '../../app/session.jsx';
import { useAction } from '../../app/toast.jsx';
import { Avatar, Button, Card, cx, H2, Icon, Input, Meta, Notice, Panel, Segmented, Switch } from '../../ui/index.jsx';
import PasswordForm from '../PasswordForm.jsx';

export default function Account() {
  const { t, lang, setLang, theme, setTheme, lively, setLively, dateTime } = usePrefs();
  const { user, access, signOut } = useSession();
  return (
    <>
      <Card className="flex flex-wrap items-center gap-4">
        <Avatar name={user.display_name || user.username} size={56} />
        <div className="min-w-0 flex-1 basis-48">
          <H2>
            <bdi>{user.display_name || user.username}</bdi>
          </H2>
          <Meta parts={[`@${user.username}`, access.role, user.last_login_at && t('lastSeen', { date: dateTime(user.last_login_at) })]} />
        </div>
        <Button icon="exit" onClick={signOut}>
          {t('signOut')}
        </Button>
      </Card>
      <Panel icon="sun" tone="amber" title={t('languageAndLook')} text={t('onThisDevice')}>
        <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label={t('look')}>
          {[
            ['light', t('light')],
            ['dark', t('dark')],
          ].map(([id, name]) => (
            <LookCard key={id} dark={id === 'dark'} name={name} on={theme === id} onClick={() => setTheme(id)} />
          ))}
        </div>
        <Row name={t('language')} text={t('languageText')}>
          <Segmented
            label={t('language')}
            value={lang}
            onChange={setLang}
            items={[
              ['ar', 'عربي'],
              ['en', 'English'],
            ]}
          />
        </Row>
        <Switch
          label={t('movement')}
          help={t('movementText')}
          checked={lively === 'on'}
          onChange={(e) => setLively(e.target.checked ? 'on' : 'off')}
        />
      </Panel>
      <Panel icon="settings" title={t('changePassword')} text={t('changePasswordText')}>
        <div className="max-w-[400px]">
          <PasswordForm action={t('changePassword')} />
        </div>
      </Panel>
      <OdooKey />
    </>
  );
}

// A small picture of the app in light or dark.
function LookCard({ dark, name, on, onClick }) {
  const c = dark ? ['#071d21', '#0f3238', '#24525a', '#2ff3d6'] : ['#eef3ef', '#ffffff', '#cfd8d4', '#0f8c7c'];
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cx(
        'flex cursor-pointer flex-col gap-2 rounded-lg border-2 p-2 text-start',
        on ? 'border-action' : 'border-line hover:border-line-strong',
      )}
    >
      <svg aria-hidden="true" viewBox="0 0 200 92" className="w-full rounded-md">
        <rect width="200" height="92" fill={c[0]} />
        <rect width="34" height="92" fill="#0c2e33" />
        <rect x="8" y="12" width="18" height="4" rx="2" fill="#f2b84b" />
        <path d="M8 26H26M8 36H22M8 46H24" stroke="#a8c4c0" strokeWidth="3" />
        <rect x="44" y="10" width="146" height="24" rx="5" fill="#08262b" />
        <circle cx="176" cy="22" r="6" fill={c[3]} />
        {[44, 95, 146].map((x) => (
          <g key={x}>
            <rect x={x} y="42" width="44" height="40" rx="5" fill={c[1]} stroke={c[2]} />
            <path d={`M${x + 7} 53H${x + 24}M${x + 7} 63H${x + 35}`} stroke={c[2]} strokeWidth="4" />
          </g>
        ))}
      </svg>
      <span className="flex items-center gap-2 px-1 font-semibold">
        <span className="flex-1">{name}</span>
        {on && <Icon name="check" size={16} className="text-link" />}
      </span>
    </button>
  );
}
// A setting with its name on one side and its control on the other.
export const Row = ({ name, text, children }) => (
  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
    <span>
      <b className="block font-semibold">{name}</b>
      {text && <span className="block text-sm/[22px] text-muted">{text}</span>}
    </span>
    {children}
  </div>
);

function OdooKey() {
  const { t } = usePrefs();
  const { user, setUser } = useSession();
  const [run, busy] = useAction();
  const [login, setLogin] = useState(user.odoo_login ?? '');
  const [key, setKey] = useState('');
  return (
    <Panel icon="send" tone="blue" title={t('myOdooKey')} text={t('myOdooKeyText')}>
      {user.odoo_key_set && <Notice kind="success">{t('keySaved', { login: user.odoo_login })}</Notice>}
      <form
        noValidate
        className="flex max-w-[400px] flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run(async () => setUser(await api.saveOdooKey(login.trim(), key)), t('saved'))) setKey('');
        }}
      >
        <Input label={t('odooLogin')} value={login} onChange={(e) => setLogin(e.target.value)} dir="ltr" autoComplete="off" />
        <Input label={t('apiKey')} type="password" value={key} onChange={(e) => setKey(e.target.value)} dir="ltr" autoComplete="off" />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" kind="main" busy={busy === 'on'} disabled={!login.trim() || !key}>
            {t('checkAndSave')}
          </Button>
          {user.odoo_key_set && (
            <Button
              kind="danger"
              busy={busy === 'remove'}
              onClick={() =>
                run(
                  async () => {
                    setUser(await api.removeOdooKey());
                    setLogin('');
                  },
                  t('keyRemoved'),
                  'remove',
                )
              }
            >
              {t('removeKey')}
            </Button>
          )}
        </div>
      </form>
    </Panel>
  );
}
