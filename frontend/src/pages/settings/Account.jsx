import { useState } from 'react';
import { api } from '../../api/index.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useSession } from '../../app/session.jsx';
import { useAction } from '../../app/toast.jsx';
import { Avatar, Button, Card, H2, Input, Meta, Notice, Segmented, Switch } from '../../ui/index.jsx';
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
      <Card className="flex flex-col gap-4">
        <H2>{t('languageAndLook')}</H2>
        <div className="flex flex-wrap gap-6">
          <Segmented
            label={t('language')}
            value={lang}
            onChange={setLang}
            items={[
              ['ar', 'عربي'],
              ['en', 'English'],
            ]}
          />
          <Segmented
            label={t('look')}
            value={theme}
            onChange={setTheme}
            items={[
              ['light', t('light')],
              ['dark', t('dark')],
            ]}
          />
        </div>
        <Switch
          label={t('movement')}
          help={t('movementText')}
          checked={lively === 'on'}
          onChange={(e) => setLively(e.target.checked ? 'on' : 'off')}
        />
      </Card>
      <Card className="flex flex-col gap-4">
        <H2>{t('changePassword')}</H2>
        <div className="max-w-[400px]">
          <PasswordForm action={t('changePassword')} />
        </div>
      </Card>
      <OdooKey />
    </>
  );
}

function OdooKey() {
  const { t } = usePrefs();
  const { user, setUser } = useSession();
  const [run, busy] = useAction();
  const [login, setLogin] = useState(user.odoo_login ?? '');
  const [key, setKey] = useState('');
  return (
    <Card className="flex flex-col gap-4">
      <div>
        <H2>{t('myOdooKey')}</H2>
        <p className="text-muted">{t('myOdooKeyText')}</p>
      </div>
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
    </Card>
  );
}
