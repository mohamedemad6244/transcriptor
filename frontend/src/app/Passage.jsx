import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { GATHER, mountPassage } from '../feathers/passage.js';
import { usePrefs } from './prefs.jsx';

// Pages with their own tabs change calmly, without feathers.
const place = (path) => (/^\/(settings|team)\//.test(path + '/') ? path.split('/')[1] : path);

// Listens to every link inside the app. It holds the click for a quarter of a second while the feathers gather.
// Links that open a new tab, leave the app or stay on the same page are not touched.
export default function Passage() {
  const { lively } = usePrefs();
  const { pathname } = useLocation();
  const go = useNavigate();
  const canvas = useRef(null);
  const feathers = useRef(null);
  const last = useRef(pathname);
  const here = useRef(pathname);
  here.current = pathname;
  const on = lively === 'on' && !matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (!on) return;
    const f = (feathers.current = mountPassage(canvas.current));
    let timer = 0;
    const click = (e) => {
      const a = e.target.closest?.('a[href]');
      if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (a.target || a.origin !== location.origin || a.hasAttribute('download') || a.getAttribute('href')[0] !== '/') return;
      if (place(a.pathname) === place(here.current)) return;
      e.preventDefault();
      clearTimeout(timer);
      f.gather();
      timer = setTimeout(() => go(a.pathname + a.search + a.hash), GATHER);
    };
    const root = canvas.current.closest('[data-app]');
    root.addEventListener('click', click, true);
    return () => {
      clearTimeout(timer);
      root.removeEventListener('click', click, true);
      f.stop();
      feathers.current = null;
    };
  }, [on, go]);

  useEffect(() => {
    if (place(last.current) !== place(pathname)) feathers.current?.open();
    last.current = pathname;
  }, [pathname]);

  return <canvas ref={canvas} aria-hidden="true" className="passage" />;
}
export const pageKey = place;
