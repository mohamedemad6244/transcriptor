// The names under which the browser keeps the session, language and theme.
// OLD is for replacing an earlier app: write the names it used, and each value is copied over once,
// so people stay signed in and keep their language. The values must mean the same thing in both apps.
export const KEYS = { session: 'dawwin-session', lang: 'dawwin-lang', theme: 'dawwin-theme' };
const OLD = { session: '', lang: '', theme: '' };

export const read = (key, fallback = null) => {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback; // private window
  }
};
export const save = (key, value) => {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* private window: kept until the page closes */
  }
};

for (const [name, old] of Object.entries(OLD)) {
  const value = old && read(old);
  if (!value) continue;
  if (!read(KEYS[name])) save(KEYS[name], value);
  save(old, null);
}
