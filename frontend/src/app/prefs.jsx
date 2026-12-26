import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { COUNT, WORDS } from '../copy/app.js';
import { followPointer } from './lively.js';
import { KEYS, read, save } from './saved.js';

const Prefs = createContext(null);
export const usePrefs = () => useContext(Prefs);

export const isoDate = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
// A deadline can be a date (2026-12-24) or the words said in the meeting ("Thursday").
export const asDate = (value) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
  return m ? new Date(+m[1], m[2] - 1, +m[3]) : null;
};

export function PrefsProvider({ children }) {
  const [lang, setLang] = useState(() => read(KEYS.lang, 'ar'));
  const [theme, setTheme] = useState(() => read(KEYS.theme, matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const [lively, setLively] = useState(() => read(KEYS.lively, 'on'));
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
    document.documentElement.toggleAttribute('data-lively', lively === 'on');
    save(KEYS.lively, lively);
    if (lively === 'on') return followPointer();
  }, [lively]);

  const value = useMemo(() => {
    const at = lang === 'ar' ? 0 : 1;
    const locale = lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
    const plural = new Intl.PluralRules(lang === 'ar' ? 'ar' : 'en');
    const fmt = (options) => {
      const f = new Intl.DateTimeFormat(locale, options);
      return (d) => {
        const x = d instanceof Date ? d : new Date(d);
        return d && !Number.isNaN(+x) ? f.format(x) : '';
      };
    };
    const fill = (text, vars) => (vars ? text.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '') : text);
    const date = fmt({ day: 'numeric', month: 'long' });
    const longDate = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
    return {
      lang,
      theme,
      dir,
      lively,
      setLively,
      setLang,
      setTheme,
      t: (key, vars) => {
        const pair = WORDS[key];
        if (!pair) {
          if (import.meta.env.DEV) throw new Error(`Missing words: ${key}`);
          return key;
        }
        return fill(pair[at], vars);
      },
      has: (key) => key in WORDS,
      // count('task', 3) gives "3 tasks" with the right Arabic form.
      count: (key, n) => {
        const forms = COUNT[key][at];
        return fill(forms[plural.select(n)] ?? forms.other, { n: new Intl.NumberFormat(locale).format(n) });
      },
      number: (n) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n),
      date,
      longDate,
      dateTime: fmt({ day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }),
      clock: fmt({ hour: 'numeric', minute: '2-digit' }),
      due: (value) => {
        const d = asDate(value);
        return d ? longDate(d) : value || '';
      },
    };
  }, [lang, theme, dir, lively]);

  return <Prefs value={value}>{children}</Prefs>;
}
