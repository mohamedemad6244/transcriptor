import data from './feather-data.json';

// Feathers that carry the person from one page to the next.
// gather(): they fly to the middle over the old page. open(): they burst outwards and the new page appears behind them.
export const GATHER = 260;
const OPEN = 620;
const shape = new Path2D(data.feather);

export function mountPassage(el) {
  const ctx = el.getContext('2d');
  let raf = 0,
    phase = '',
    t0 = 0,
    W = 0,
    H = 0,
    cx = 0,
    cy = 0,
    flock = [],
    sprites = [];
  const dpr = Math.min(1.5, devicePixelRatio || 1);
  const start = () => {
    W = innerWidth;
    H = innerHeight;
    el.width = W * dpr;
    el.height = H * dpr;
    const m = el.parentElement.getBoundingClientRect();
    cx = m.left + m.width / 2;
    cy = H * 0.46;
    const css = getComputedStyle(el);
    sprites = ['--wing-1', '--wing-2', '--wing-3', '--wing-1'].map((name) => {
      const k = document.createElement('canvas'),
        x = k.getContext('2d');
      k.width = 220;
      k.height = 110;
      x.translate(112, 56);
      x.scale(1.6, 1.6);
      x.fillStyle = x.shadowColor = css.getPropertyValue(name).trim();
      x.shadowBlur = 14;
      x.fill(shape);
      return k;
    });
    flock = Array.from({ length: W < 700 ? 170 : 380 }, (_, i) => ({
      a: Math.random() * 6.283,
      near: 14 + Math.sqrt(Math.random()) * Math.min(190, W * 0.3),
      far: Math.hypot(W, H) * (0.45 + Math.random() * 0.3),
      wait: Math.random() * 0.25,
      size: 34 + Math.random() * 62,
      c: i % 4,
    }));
  };
  const frame = () => {
    raf = 0;
    const t = (performance.now() - t0) / (phase === 'gather' ? GATHER : OPEN);
    if (phase === 'open' && t >= 1) return stop();
    // If the next page never comes (the person was stopped, or it is the same page), let them go.
    if (phase === 'gather' && t > 4) return open();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, el.width, el.height);
    for (const f of flock) {
      const p = Math.min(1, Math.max(0, (t - f.wait) / (1 - f.wait))),
        coming = phase === 'gather',
        e = coming ? 1 - (1 - p) ** 2 : p * p * (1.6 - 0.6 * p),
        r = coming ? f.far + (f.near - f.far) * e : f.near + (f.far - f.near) * e,
        turn = coming ? (1 - e) * -1.5 + Math.max(0, t - 1) * 1.2 : e * 1.5 + t * 0.4,
        a = f.a + turn,
        look = a + (coming ? 2.5 : 0.75),
        x = cx + Math.cos(a) * r,
        y = cy + Math.sin(a) * r * 0.86;
      ctx.globalAlpha = coming ? Math.min(1, t * 3) : Math.min(1, (1 - t) * 2.6);
      const c = Math.cos(look) * dpr,
        s = Math.sin(look) * dpr;
      ctx.setTransform(c, s, -s, c, x * dpr, y * dpr);
      ctx.drawImage(sprites[f.c], -f.size / 2, -f.size / 4, f.size, f.size / 2);
    }
    raf = requestAnimationFrame(frame);
  };
  const run = (name) => {
    phase = name;
    t0 = performance.now();
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    phase = '';
    el.width = el.height = 0;
  };
  const open = () => {
    if (!phase) start();
    if (phase !== 'open') run('open');
  };
  return {
    gather: () => {
      start();
      run('gather');
    },
    open,
    stop,
  };
}
