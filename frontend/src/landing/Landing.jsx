import { useEffect, useState } from 'react';
import LandingPage from './LandingPage.jsx';
import SignUp from './SignUp.jsx';
import { KEYS, read, save } from '../app/saved.js';
import './landing.css';

// The public website: landing page and sign up, with the language and theme switches.
export default function Landing({
  start = 'home',
  links = { signIn: '/login', newMeeting: '/meetings/new', meetings: '/meetings' },
  onCreateAccount,
  onCreateWorkspace,
}) {
  const [lang, setLang] = useState(() => read(KEYS.lang, 'ar'));
  const [theme, setTheme] = useState(() => read(KEYS.theme, matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const [still, setStill] = useState(false);
  const [page, setPage] = useState(start);
  const dir = lang === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    save(KEYS.lang, lang);
  }, [lang, dir]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    save(KEYS.theme, theme);
  }, [theme]);
  useEffect(() => {
    scrollTo(0, 0);
  }, [page]);

  const shared = {
    lang,
    theme,
    still,
    links,
    onLang: () => setLang(lang === 'ar' ? 'en' : 'ar'),
    onTheme: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
  };
  return (
    <div className={`dw ${theme} ${lang}${still ? ' still' : ''}`} dir={dir} lang={lang}>
      {page === 'home' ? (
        <LandingPage {...shared} onStill={() => setStill(!still)} onStart={() => setPage('account')} />
      ) : (
        <SignUp
          {...shared}
          start={page}
          onHome={() => setPage('home')}
          onCreateAccount={onCreateAccount}
          onCreateWorkspace={onCreateWorkspace}
        />
      )}
    </div>
  );
}
