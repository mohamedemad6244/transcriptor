import { usePrefs } from '../app/prefs.jsx';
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
      <aside className="hidden flex-col justify-center gap-10 bg-night p-16 dark:bg-card dark:border-s dark:border-line lg:flex">
        <img src="/brand/symbol-white.svg" alt="" className="h-44 self-start" />
        <p className="font-display text-[56px]/[84px] font-bold text-white">
          {t('sloganA')}
          <br />
          {t('sloganB')} <span className="text-[#f2b84b]">{t('sloganC')}</span>
        </p>
        <p className="max-w-[440px] text-[17px]/[30px] text-nav-text">{t('signInSide')}</p>
      </aside>
    </div>
  );
}
