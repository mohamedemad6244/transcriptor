// The feather animation: 795 feathers that fly, gather and move away from the pointer.
// scene "hero": scattered feathers become the falcon, then a task list, then the falcon again.
// scene "flow": the falcon becomes more complete at each sign up step (account, space, ready).
// scene "last": a flock that gathers into a check mark.
// It stops when it is off screen, when "still" is true, and when the person asks their device for less motion.
import data from './feather-data.json';

const FE = data.feather,
  PTS = data.points,
  EYE = data.eye,
  TICK = data.tick;
export const FEATHER = FE;

// get() returns { lang: 'ar' | 'en', theme: 'light' | 'dark', still: boolean, step?: 'account' | 'space' | 'ready' }
export function mountFeathers(el, scene, get) {
  const mq = matchMedia('(prefers-reduced-motion: reduce)'),
    quiet = () => get().still || mq.matches;
  let started = false;
  const ctx = el.getContext('2d'),
    n = PTS.length / 6,
    shape = new Path2D(FE),
    P = [];
  let W = 0,
    H = 0,
    raf = 0,
    seen = true,
    t0 = performance.now(),
    last = t0,
    dpr = Math.min(2, devicePixelRatio || 1),
    sprites = [],
    mouse = null,
    first = true;
  for (let i = 0; i < n; i++)
    P.push({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      a: Math.random() * 6.28,
      r: Math.random(),
      q: Math.random(),
      s: 0.8 + Math.random() * 0.4,
      c: i >= n - EYE ? 3 : i % 3,
    });
  const colors = () => {
    const c = getComputedStyle(el),
      g = (v) => c.getPropertyValue(v).trim() || '#0B4F4E';
    sprites = [g('--f1'), g('--f2'), g('--f3'), g('--accent')].map((col) => {
      const k = document.createElement('canvas'),
        z = 48 * dpr;
      k.width = z;
      k.height = z * 0.5;
      const x = k.getContext('2d');
      x.translate(z / 2, z / 4);
      x.scale(z / 104, z / 104);
      x.fillStyle = col;
      x.fill(shape);
      return k;
    });
  };
  const box = () => {
    const rtl = get().lang === 'ar',
      nar = W < (scene === 'flow' ? 560 : 900);
    if (scene === 'flow') {
      const s = Math.min((W * 0.72) / 457, (H * (nar ? 0.74 : 0.62)) / 400);
      return { s, x: (W - 457 * s) / 2, y: (H - 400 * s) * (nar ? 0.22 : 0.38) };
    }
    if (scene === 'last') {
      const s = nar ? Math.min((W * 0.62) / 457, 0.6) : Math.min((W * 0.36) / 457, (H * 0.72) / 400),
        pad = Math.max(56, (W - 1280) / 2 + 40);
      return { s, x: nar ? (W - 457 * s) / 2 : rtl ? pad : W - pad - 457 * s, y: nar ? 64 : (H - 400 * s) / 2 };
    }
    if (nar) {
      const s = Math.min((W * 0.74) / 457, 0.68);
      return { s, x: (W - 457 * s) / 2, y: 92 };
    }
    const s = Math.min((W * 0.405) / 457, (H * 0.7) / 400, 1.6),
      pad = Math.max(48, (W - 1280) / 2 + 24);
    return { s, x: rtl ? pad : W - pad - 457 * s, y: (H - 400 * s) / 2 + 26 };
  };
  const target = (p, i, t, b) => {
    const step = { account: 0.3, space: 0.68, ready: 1 }[get().step] || 1,
      j = i * 6,
      cyc = (t - 4) % 17,
      list = scene === 'hero' && t > 4 && cyc > 7.2 && cyc < 13.2,
      o = list ? 3 : 0;
    if (scene === 'last') {
      const c2 = t % 19,
        up = quiet() || (c2 > 2.2 + p.q * 1.6 && c2 < 14 + p.q * 2.4);
      if (up)
        return {
          x: b.x + TICK[i * 3] * b.s,
          y: b.y + TICK[i * 3 + 1] * b.s + Math.sin(t * 1.4 - TICK[i * 3] * 0.014) * 2.4 * b.s,
          a: (TICK[i * 3 + 2] * Math.PI) / 180,
          k: 0.008 + p.r * 0.012,
        };
      const u = t * (0.2 + p.r * 0.16) + p.r * 30,
        cx = b.x + 228 * b.s,
        cy = b.y + 200 * b.s;
      return {
        x: cx + 330 * b.s * Math.sin(u + p.q * 5) * (0.4 + p.q * 0.7),
        y: cy + 230 * b.s * Math.cos(u * 1.4 + p.r * 9) * (0.4 + p.q * 0.7),
        a: null,
        k: 0.0032,
      };
    }
    if (scene === 'flow' && p.q > step) {
      const u = t * (0.12 + p.r * 0.14) + p.r * 40;
      return { x: W * (0.5 + 0.46 * Math.sin(u * 1.3 + p.q * 9)), y: H * (0.45 + 0.42 * Math.cos(u + p.r * 11)), a: null, k: 0.0022 };
    }
    const wave = list ? 0 : Math.sin(t * 1.5 - PTS[j] * 0.016) * 2.2 * (PTS[j] / 457);
    return {
      x: b.x + PTS[j + o] * b.s,
      y: b.y + PTS[j + o + 1] * b.s + wave * b.s,
      a: (PTS[j + o + 2] * Math.PI) / 180,
      k: 0.011 + p.r * 0.014,
    };
  };
  const draw = (b) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const L = 23 * b.s;
    for (const p of P) {
      const c = Math.cos(p.a),
        s = Math.sin(p.a),
        w = L * p.s;
      ctx.setTransform(dpr * c, dpr * s, -dpr * s, dpr * c, dpr * p.x, dpr * p.y);
      ctx.drawImage(sprites[p.c], -w / 2, -w / 4, w, w / 2);
    }
  };
  const settle = () => {
    const b = box();
    P.forEach((p, i) => {
      const g = target(p, i, 0, b);
      p.x = g.x;
      p.y = g.y;
      p.vx = p.vy = 0;
      if (g.a !== null) p.a = g.a;
    });
    draw(b);
  };
  const frame = (now) => {
    raf = 0;
    if (!seen || quiet()) return;
    const dt = Math.min(2.2, (now - last) / 16.7),
      t = (now - t0) / 1000,
      b = box();
    last = now;
    for (let i = 0; i < P.length; i++) {
      const p = P[i],
        g = target(p, i, t, b);
      if (t < p.r * 1.3) g.k *= 0.12;
      const dx = g.x - p.x,
        dy = g.y - p.y,
        d = Math.hypot(dx, dy),
        sw = Math.min(1, d / 260) * 0.5;
      p.vx += (dx * g.k - dy * g.k * sw) * dt;
      p.vy += (dy * g.k + dx * g.k * sw) * dt;
      if (mouse) {
        const mx = p.x - mouse.x,
          my = p.y - mouse.y,
          m = mx * mx + my * my,
          R = 96;
        if (m < R * R) {
          const f = (1 - Math.sqrt(m) / R) * 3.4 * dt,
            l = Math.sqrt(m) || 1;
          p.vx += (mx / l) * f;
          p.vy += (my / l) * f;
        }
      }
      const f = Math.pow(0.86, dt);
      p.vx *= f;
      p.vy *= f;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const sp = Math.hypot(p.vx, p.vy),
        fly = g.a === null ? 1 : Math.min(1, sp / 2.4),
        want = Math.atan2(p.vy, p.vx);
      let to = g.a === null ? want : g.a + Math.atan2(Math.sin(want - g.a), Math.cos(want - g.a)) * fly;
      p.a += Math.atan2(Math.sin(to - p.a), Math.cos(to - p.a)) * Math.min(1, 0.16 * dt);
    }
    draw(b);
    raf = requestAnimationFrame(frame);
  };
  const wake = () => {
    if (quiet()) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      settle();
    } else if (!raf && seen) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  const size = () => {
    const w = el.clientWidth,
      h = el.clientHeight;
    if (!w || !h || (w === W && h === H)) return;
    W = w;
    H = h;
    el.width = W * dpr;
    el.height = H * dpr;
    if (!sprites.length) colors();
    if (first) {
      first = false;
      P.forEach((p) => {
        p.x = W * (scene === 'hero' ? Math.random() * 1.5 - 0.25 : Math.random());
        p.y = H * (0.1 + Math.random() * 0.85);
      });
    }
    quiet() ? settle() : (draw(box()), wake());
  };
  const host = el.parentElement,
    move = (e) => {
      const r = el.getBoundingClientRect(),
        z = r.width / (el.clientWidth || 1) || 1;
      mouse = { x: (e.clientX - r.left) / z, y: (e.clientY - r.top) / z };
    },
    out = () => {
      mouse = null;
    };
  host.addEventListener('pointermove', move);
  host.addEventListener('pointerleave', out);
  const ro = new ResizeObserver(size);
  ro.observe(el);
  const io = new IntersectionObserver((x) => {
    seen = x[x.length - 1].isIntersecting;
    if (seen && scene === 'last' && !started) {
      started = true;
      t0 = performance.now();
    }
    wake();
  });
  io.observe(el);
  let look = get().theme + get().still;
  mq.addEventListener('change', wake);
  const api = {
    refresh: () => {
      const l = get().theme + get().still;
      if (l !== look) {
        look = l;
        colors();
        wake();
      }
      if (quiet()) settle();
    },
    stop: () => {
      cancelAnimationFrame(raf);
      raf = 0;
      seen = false;
      mq.removeEventListener('change', wake);
      ro.disconnect();
      io.disconnect();
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerleave', out);
    },
  };
  size();
  return api;
}
