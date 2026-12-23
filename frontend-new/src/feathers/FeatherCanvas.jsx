import { useEffect, useRef } from 'react';
import { mountFeathers } from './feathers.js';

// Fills its parent, so the parent needs "position: relative" and a height.
// Colours come from the CSS variables --f1, --f2, --f3 and --accent of the parent.
export default function FeatherCanvas({ scene = 'hero', lang = 'ar', theme = 'light', still = false, step, label, style }) {
  const canvas = useRef(null);
  const anim = useRef(null);
  const now = useRef({});
  now.current = { lang, theme, still, step };

  useEffect(() => {
    anim.current = mountFeathers(canvas.current, scene, () => now.current);
    return () => anim.current.stop();
  }, [scene]);

  useEffect(() => {
    anim.current?.refresh();
  }, [lang, theme, still, step]);

  return <canvas ref={canvas} style={style} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} />;
}
