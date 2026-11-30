import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ar } from './ar';

/**
 * Minimal two-language i18n.
 *
 * Keys are the English text itself, so a component reads naturally
 * (`t('Meetings')`) and a missing Arabic entry simply shows the English.
 * Placeholders use {name}: t('{n} results', { n: 3 }).
 */

export type Lang = 'en' | 'ar';
type Vars = Record<string, string | number>;

interface I18n {
  lang: Lang;
  dir: 'ltr' | 'rtl';
  setLang: (lang: Lang) => void;
  t: (text: string, vars?: Vars) => string;
  /** Locale for dates and numbers. */
  locale: string;
}

const STORAGE_KEY = 'ms-lang';

function readSavedLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'ar' || saved === 'en') return saved;
  } catch {
    /* storage blocked: fall through to the default */
  }
  return 'en';
}

function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}

export function translate(lang: Lang, text: string, vars?: Vars): string {
  const base = lang === 'ar' ? ar[text] ?? text : text;
  return fill(base, vars);
}

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readSavedLang);
  const dir = lang === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* not critical */
    }
  }, [lang, dir]);

  const t = useCallback((text: string, vars?: Vars) => translate(lang, text, vars), [lang]);

  const value = useMemo<I18n>(
    () => ({ lang, dir, setLang: setLangState, t, locale: lang === 'ar' ? 'ar-EG' : 'en-US' }),
    [lang, dir, t],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside <I18nProvider>');
  return value;
}
