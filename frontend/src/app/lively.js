import { useEffect, useRef, useState } from 'react';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// The light around the boxes: every box with the class "glow" learns where the pointer is.
// The light itself is drawn in styles/lively.css.
export function followPointer() {
  if (!matchMedia('(hover: hover)').matches) return;
  let at = null,
    raf = 0;
  const paint = () => {
    raf = 0;
    for (const box of document.querySelectorAll('.glow')) {
      const r = box.getBoundingClientRect();
      if (r.bottom < -200 || r.top > innerHeight + 200) continue;
      box.style.setProperty('--mx', at ? `${Math.round(at.x - r.left)}px` : '-999px');
      box.style.setProperty('--my', at ? `${Math.round(at.y - r.top)}px` : '-999px');
    }
  };
  const go = () => (raf ||= requestAnimationFrame(paint));
  const move = (e) => {
    at = { x: e.clientX, y: e.clientY };
    go();
  };
  const out = () => {
    at = null;
    go();
  };
  addEventListener('pointermove', move, { passive: true });
  addEventListener('scroll', go, { passive: true });
  document.documentElement.addEventListener('pointerleave', out);
  return () => {
    cancelAnimationFrame(raf);
    removeEventListener('pointermove', move);
    removeEventListener('scroll', go);
    document.documentElement.removeEventListener('pointerleave', out);
  };
}

// Counts up to a number the first time it is shown, and between values after that.
export function useCountUp(value, on) {
  const [shown, setShown] = useState(on && !still() ? 0 : value);
  const from = useRef(shown);
  useEffect(() => {
    if (!on || still() || from.current === value) {
      from.current = value;
      setShown(value);
      return;
    }
    const start = from.current,
      t0 = performance.now();
    let raf = requestAnimationFrame(function step(now) {
      const p = Math.min(1, Math.max(0, (now - t0) / 800));
      from.current = p === 1 ? value : Math.round(start + (value - start) * (1 - (1 - p) ** 3));
      setShown(from.current);
      if (p < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [value, on]);
  return shown;
}
