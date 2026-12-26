import { usePrefs } from '../app/prefs.jsx';
import { Flock } from '../feathers/Feathers.jsx';
import { IconButton } from '../ui/index.jsx';

// Logo, language and theme for the pages outside the app.
export function PublicBar({ children }) {
  const { t, lang, setLang, theme, setTheme } = usePrefs();
  const logo = `/brand/lockup-${lang === 'ar' ? 'arabic' : 'english'}${theme === 'dark' ? '-white' : ''}.svg`;
  return (
    <div className="flex items-center gap-1">
      <a href="/" className="me-auto">
        <img src={logo} alt={t('brand')} className="h-14" />
      </a>
      {children}
      <button
        type="button"
        lang={lang === 'ar' ? 'en' : 'ar'}
        onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
        className="h-11 cursor-pointer rounded-md px-3 font-semibold text-link hover:bg-selected"
      >
        {t('otherLanguage')}
      </button>
      <IconButton
        icon="sun"
        label={t(theme === 'dark' ? 'lightMode' : 'darkMode')}
        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      />
    </div>
  );
}

export default function PublicFrame({ children }) {
  const { t } = usePrefs();
  return (
    <div className="grid min-h-dvh bg-card lg:grid-cols-[5fr_7fr]">
      <main className="flex flex-col p-6 sm:p-10">
        <PublicBar />
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center gap-5 py-10">{children}</div>
      </main>
      <aside className="hero rounded-none! hidden flex-col justify-end gap-8 p-16 lg:flex">
        <Flock scene="flow" step="ready" />
        <p className="relative font-display text-[44px]/[66px] font-bold text-white">
          {t('sloganA')}
          <br />
          {t('sloganB')} <span className="text-[#f2b84b]">{t('sloganC')}</span>
        </p>
        <p className="relative max-w-[440px] text-[17px]/[30px] text-nav-text">{t('signInSide')}</p>
      </aside>
    </div>
  );
}
