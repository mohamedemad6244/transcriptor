// The feather animation: 795 feathers that fly, gather and move away from the pointer.
// scene "hero": scattered feathers become the falcon, then a task list, then the falcon again.
// scene "flow": the falcon becomes more complete at each sign up step (account, space, ready).
// scene "last": a flock that gathers into a check mark.
// Inside the app:
// scene "desk": the falcon on the Today page. "step" (0 to 1) is how much of it is complete, the other feathers fly around it.
//   "say" is a number or short word: the feathers write it while it is set. "now and then" they also write "auto".
// scene "write": a sound wave that becomes lines of writing. "step" (0 to 1) is how much is written.
// scene "done": a burst that gathers into a check mark, once.
// It stops when it is off screen, when "still" is true, and when the person asks their device for less motion.
import data from './feather-data.json';

const FE = data.feather,
  PTS = data.points,
  EYE = data.eye,
  TICK = data.tick;
export const FEATHER = FE;

// get() returns { lang: 'ar' | 'en', theme: 'light' | 'dark', still: boolean, step?: 'account' | 'space' | 'ready' | 0..1, say?, auto? }
// Places for the feathers that write a number or a short word.
const written = new Map();
function write(text, n) {
  const key = `${text}|${document.fonts?.check('700 40px Alexandria')}`;
  if (written.has(key)) return written.get(key);
  const k = document.createElement('canvas'),
    x = k.getContext('2d', { willReadFrequently: true });
  k.width = 457;
  k.height = 400;
  let size = 330;
  const font = () => (x.font = `700 ${size}px Alexandria, sans-serif`);
  font();
  size = Math.min(size, (size * 430) / x.measureText(text).width);
  font();
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, 228, 212);
  const px = x.getImageData(0, 0, 457, 400).data,
    all = [];
  for (let b = 0; b < 400; b += 3) for (let a = 0; a < 457; a += 3) if (px[(b * 457 + a) * 4 + 3] > 128) all.push([a, b]);
  const out = Array.from({ length: n }, (_, i) => all[Math.floor(((i + 0.5) / n) * all.length)] ?? [228, 200]);
  // Mixed, so the feathers cross each other on the way.
  for (let i = n - 1; i > 0; i--) {
    const j = (i * 7919) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  if (written.size > 20) written.clear();
  written.set(key, out);
  return out;
}

export function mountFeathers(el, scene, get) {
  const mq = matchMedia('(prefers-reduced-motion: reduce)'),
    quiet = () => get().still || mq.matches;
  let started = false;
  const ctx = el.getContext('2d'),
    n = PTS.length / 6,
    app = scene === 'desk' || scene === 'write' || scene === 'done',
    AIR = app ? 1.7 : 1, // room around each feather for its glow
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
        z = 48 * dpr * AIR;
      k.width = z;
      k.height = z * 0.5;
      const x = k.getContext('2d');
      x.translate(z / 2, z / 4);
      x.scale(z / 104 / AIR, z / 104 / AIR);
      if (AIR > 1) {
        x.shadowColor = col;
        x.shadowBlur = 7 * dpr;
      }
      x.fillStyle = col;
      x.fill(shape);
      return k;
    });
  };
  const box = () => {
    const rtl = get().lang === 'ar',
      nar = W < (scene === 'flow' ? 560 : 900);
    if (scene === 'desk') {
      if (W < 640) {
        const s = Math.min((W * 0.6) / 457, 0.34);
        return { s, x: (W - 457 * s) / 2, y: 18 };
      }
      const s = Math.min((H * 0.84) / 400, (W * 0.42) / 457);
      return { s, x: rtl ? 44 : W - 44 - 457 * s, y: (H - 400 * s) / 2 };
    }
    if (scene === 'write') return { s: 0.6, x: 0, y: 0 };
    if (scene === 'done') {
      const s = Math.min((H * 0.86) / 400, (W * 0.8) / 457);
      return { s, x: (W - 457 * s) / 2, y: (H - 400 * s) / 2 };
    }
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
    if (scene === 'desk') {
      const { say, auto, step: part = 1 } = get(),
        c3 = (t - 7) % 15,
        text = say || (auto && t > 7 && c3 > 4 && c3 < 8.4 ? auto : '');
      if (text) {
        const at = write(String(text), P.length)[i];
        return {
          x: b.x + at[0] * b.s,
          y: b.y + at[1] * b.s + Math.sin(t * 1.7 - at[0] * 0.02) * 1.6 * b.s,
          a: -0.35,
          k: 0.014 + p.r * 0.016,
        };
      }
      if (p.q > part) {
        const u = t * (0.16 + p.r * 0.16) + p.r * 40;
        return {
          x: b.x + b.s * (228 + 300 * Math.sin(u + p.q * 9) * (0.55 + p.r * 0.5)),
          y: b.y + b.s * (200 + 210 * Math.cos(u * 1.35 + p.r * 11) * (0.55 + p.q * 0.4)),
          a: null,
          k: 0.0034,
        };
      }
    }
    if (scene === 'write') {
      const u = i / P.length,
        part = get().step || 0;
      if (u < part) {
        const row = Math.floor(u * 3),
          f = (u * 3 - row) * [0.96, 0.88, 0.62][row],
          x = 12 + f * (W - 24);
        return {
          x: get().lang === 'ar' ? W - x : x,
          y: H - 58 + row * 22 + Math.sin(t * 1.6 + f * 20) * 0.8,
          a: 0,
          k: 0.012 + p.r * 0.012,
        };
      }
      const cols = Math.max(20, Math.floor(W / 13)),
        c = i % cols,
        v = c / cols,
        loud = Math.abs(Math.sin(v * 19 + t * 2.1) * Math.sin(v * 7.3 - t * 1.3)) * (0.35 + 0.65 * Math.sin(v * Math.PI)),
        tall = 5 + loud * (H - 84) * 0.5;
      return { x: 12 + v * (W - 24), y: (H - 72) / 2 + (p.q - 0.5) * 2 * tall, a: -1.57, k: 0.03 };
    }
    if (scene === 'done') {
      if (t < 0.45 && !quiet()) return { x: p.x + p.vx, y: p.y + p.vy, a: null, k: 0 };
      return {
        x: b.x + TICK[i * 3] * b.s,
        y: b.y + TICK[i * 3 + 1] * b.s + Math.sin(t * 1.4 - TICK[i * 3] * 0.014) * 2.4 * b.s,
        a: (TICK[i * 3 + 2] * Math.PI) / 180,
        k: 0.01 + p.r * 0.014,
      };
    }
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
    const L = 23 * b.s * AIR;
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
      if (t < p.r * (app ? 0.5 : 1.3)) g.k *= 0.12;
      else if (app) g.k *= 1.9; // people are working: arrive sooner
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
        if (scene === 'done') {
          const a = Math.random() * 6.28,
            v = 3 + Math.random() * 15;
          p.x = W / 2;
          p.y = H / 2;
          p.vx = Math.cos(a) * v * 1.6;
          p.vy = Math.sin(a) * v * 0.7;
        }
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
