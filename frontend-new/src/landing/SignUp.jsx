import { useState } from 'react';
import FeatherCanvas from '../feathers/FeatherCanvas.jsx';
import { TXT } from './copy.js';
import { LOGO } from './shared.js';

// Three steps in one place: account, space (workspace), ready.
// onCreateAccount({ name, email, password }) and onCreateWorkspace({ name, withDepartments }) may return a promise.
// If the promise fails, its error message is shown under the form and the person stays on the same step.
export default function SignUp({
  lang,
  theme,
  still,
  links,
  start = 'account',
  onLang,
  onTheme,
  onHome,
  onCreateAccount,
  onCreateWorkspace,
}) {
  const [screen, setScreen] = useState(start);
  const [space, setSpace] = useState('');
  const [bad, setBad] = useState({});
  const [busy, setBusy] = useState(false);
  const t = TXT[lang];

  const send = async (form, errors, work, next) => {
    setBad(errors);
    const first = Object.keys(errors)[0];
    if (first) {
      form.elements[first].focus();
      return;
    }
    setBusy(true);
    try {
      await work();
      setScreen(next);
    } catch (err) {
      setBad({ form: err?.message || t.eForm });
    } finally {
      setBusy(false);
    }
  };
  const submitAccount = (ev) => {
    ev.preventDefault();
    const form = ev.currentTarget,
      f = Object.fromEntries(new FormData(form)),
      errors = {};
    if (!f.name.trim()) errors.name = 1;
    if (!/^\S+@\S+\.\S+$/.test(f.mail)) errors.mail = 1;
    if (f.pass.length < 8) errors.pass = 1;
    send(form, errors, () => onCreateAccount?.({ name: f.name.trim(), email: f.mail, password: f.pass }), 'space');
  };
  const submitSpace = (ev) => {
    ev.preventDefault();
    const form = ev.currentTarget,
      f = Object.fromEntries(new FormData(form)),
      errors = {};
    if (!f.space.trim()) errors.space = 1;
    send(
      form,
      errors,
      async () => {
        await onCreateWorkspace?.({ name: f.space.trim(), withDepartments: f.deps === 'on' });
        setSpace(f.space.trim());
      },
      'ready',
    );
  };

  const isAccount = screen === 'account',
    isSpace = screen === 'space',
    isReady = screen === 'ready';
  const otherLang = lang === 'ar' ? 'en' : 'ar',
    logo = LOGO[lang + theme],
    themeLabel = theme === 'dark' ? t.toLight : t.toDark;
  const flipLang = () => {
      setBad({});
      onLang();
    },
    flipTheme = onTheme,
    goHome = onHome,
    goAccount = () => {
      setBad({});
      setScreen('account');
    };
  const e = { name: !!bad.name, mail: !!bad.mail, pass: !!bad.pass, space: !!bad.space };
  const m = {
    name: bad.name ? t.eName : '',
    mail: bad.mail ? t.eMail : '',
    pass: bad.pass ? t.ePass : '',
    space: bad.space ? t.eSpace : '',
  };
  const readyTitle =
    lang === 'ar' ? (space ? `مساحة «${space}» جاهزة` : 'مساحة العمل جاهزة') : space ? `${space} is ready` : 'Your workspace is ready';
  const stageText = t.st[{ account: 0, space: 1, ready: 2 }[screen]];

  return (
    <main className="flow">
      <div className="panel">
        <header>
          <button
            type="button"
            onClick={goHome}
            aria-label={t.home}
            style={{ border: '0', background: 'transparent', padding: '0', cursor: 'pointer', marginInlineEnd: 'auto' }}
          >
            <img src={logo} alt={t.name} style={{ height: '56px', width: 'auto', display: 'block' }} />
          </button>
          <button type="button" className="ghost" onClick={flipLang} lang={otherLang}>
            {t.other}
          </button>
          <button type="button" className="ghost" onClick={flipTheme} aria-label={themeLabel}>
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3.6">
              <circle cx="24" cy="24" r="17" />
              <path d="M24 7A17 17 0 0 1 24 41Z" fill="var(--accent)" stroke="none" />
            </svg>
          </button>
        </header>
        {isAccount && (
          <form className="form" onSubmit={submitAccount} noValidate={true}>
            <div className="prog" role="img" aria-label={t.p1}>
              <span className="on"></span>
              <span></span>
              <span></span>
            </div>
            <div>
              <h1>{t.accH}</h1>
              <p className="note">{t.accP}</p>
            </div>
            <div className="fld">
              <label htmlFor="dw-n">{t.fName}</label>
              <input id="dw-n" name="name" type="text" autoComplete="name" aria-invalid={e.name} aria-describedby="dw-ne" />
              <span id="dw-ne" className="bad" aria-live="polite">
                {m.name}
              </span>
            </div>
            <div className="fld">
              <label htmlFor="dw-e">{t.fMail}</label>
              <input id="dw-e" name="mail" type="email" dir="ltr" autoComplete="email" aria-invalid={e.mail} aria-describedby="dw-ee" />
              <span id="dw-ee" className="bad" aria-live="polite">
                {m.mail}
              </span>
            </div>
            <div className="fld">
              <label htmlFor="dw-p">{t.fPass}</label>
              <input
                id="dw-p"
                name="pass"
                type="password"
                dir="ltr"
                autoComplete="new-password"
                aria-invalid={e.pass}
                aria-describedby="dw-pe"
              />
              <span className="note">{t.passHelp}</span>
              <span id="dw-pe" className="bad" aria-live="polite">
                {m.pass}
              </span>
            </div>
            {bad.form && (
              <p className="bad" role="alert">
                {bad.form}
              </p>
            )}
            <button type="submit" className="btn main" disabled={busy}>
              {t.accGo}
            </button>
            <p className="note">
              {t.have}{' '}
              <a href={links.signIn} style={{ fontWeight: '600' }}>
                {t.signin}
              </a>
            </p>
          </form>
        )}
        {isSpace && (
          <form className="form" onSubmit={submitSpace} noValidate={true}>
            <div className="prog" role="img" aria-label={t.p2}>
              <span className="on"></span>
              <span className="on"></span>
              <span></span>
            </div>
            <div>
              <h1>{t.spH}</h1>
              <p className="note">{t.spP}</p>
            </div>
            <div className="fld">
              <label htmlFor="dw-s">{t.fSpace}</label>
              <input
                id="dw-s"
                name="space"
                type="text"
                maxLength="80"
                autoComplete="organization"
                aria-invalid={e.space}
                aria-describedby="dw-se"
              />
              <span id="dw-se" className="bad" aria-live="polite">
                {m.space}
              </span>
            </div>
            <label className="opt">
              <input type="checkbox" name="deps" defaultChecked={true} />
              <span>
                <b>{t.depH}</b>
                <span className="note">{t.depP}</span>
              </span>
            </label>
            {bad.form && (
              <p className="bad" role="alert">
                {bad.form}
              </p>
            )}
            <button type="submit" className="btn main" disabled={busy}>
              {t.spGo}
            </button>
            <button type="button" className="ghost" style={{ alignSelf: 'flex-start' }} onClick={goAccount}>
              {t.back}
            </button>
          </form>
        )}
        {isReady && (
          <div className="form">
            <div className="prog" role="img" aria-label={t.p3}>
              <span className="on"></span>
              <span className="on"></span>
              <span className="on"></span>
            </div>
            <div>
              <h1>{readyTitle}</h1>
              <p className="note">{t.rdP}</p>
            </div>
            <a className="btn main" href={links.newMeeting}>
              {t.rdGo}
            </a>
            <a className="btn" href={links.meetings}>
              {t.rdLater}
            </a>
          </div>
        )}
      </div>
      <div className="stage">
        <FeatherCanvas scene="flow" step={screen} lang={lang} theme={theme} still={still} label={t.canvas} />
        <p>{stageText}</p>
      </div>
    </main>
  );
}
