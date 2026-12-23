import { KEYS, read, save } from '../app/saved.js';

// One place for every request. The demo build answers from src/api/demo.js instead of the network.
export const DEMO = import.meta.env.VITE_DEMO === '1';
const BASE = import.meta.env.VITE_API_URL || '/api';

let token = read(KEYS.session);
export const hasSession = () => !!token;
export const setSession = (value) => {
  token = value || null;
  save(KEYS.session, token);
};

let onSignedOut = () => {};
export const whenSignedOut = (fn) => {
  onSignedOut = fn;
};

export class ApiError extends Error {
  constructor(status, message) {
    super(message || `Error ${status}`);
    this.status = status;
  }
}
const messageOf = (body) => {
  const d = body?.detail ?? body?.message ?? body?.error;
  if (Array.isArray(d)) return d.map((x) => `${x.loc?.slice(1).join('.') ?? ''}: ${x.msg}`).join('. ');
  return typeof d === 'string' ? d : (d?.message ?? '');
};
const failed = (status, body, path) => {
  // A wrong password is also a 401, so only a session that was working is closed.
  if (status === 401 && token && path !== '/auth/login') {
    setSession(null);
    onSignedOut();
  }
  return new ApiError(status, messageOf(body));
};
const url = (path, query) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== null && v !== '') q.set(k, v);
  return `${BASE}${path}${q.size ? `?${q}` : ''}`;
};
const demo = () => import('./demo.js').then((m) => m.answer);

export async function call(method, path, { body, query, as = 'json' } = {}) {
  if (DEMO) return (await demo())(method, path, { body, query, as });
  let res;
  try {
    res = await fetch(url(path, query), {
      method,
      headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body !== undefined && { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, '');
  }
  if (!res.ok) throw failed(res.status, await res.json().catch(() => null), path);
  if (as === 'blob') return res.blob();
  return res.json().catch(() => null);
}

// A file upload with progress from 0 to 100. Returns { done, stop }.
export function upload(path, fields, onProgress) {
  if (DEMO) {
    let stopped = false;
    const done = (async () => {
      for (let p = 0; p <= 100; p += 10) {
        if (stopped) throw new ApiError(-1, '');
        onProgress(p);
        await new Promise((r) => setTimeout(r, 90));
      }
      return (await demo())('POST', path, { body: fields });
    })();
    return { done, stop: () => (stopped = true) };
  }
  const xhr = new XMLHttpRequest();
  const done = new Promise((resolve, reject) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) if (v !== undefined && v !== null) form.append(k, v);
    xhr.open('POST', url(path));
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let body = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        /* not JSON */
      }
      if (xhr.status < 300) resolve(body);
      else reject(failed(xhr.status, body, path));
    };
    xhr.onerror = () => reject(new ApiError(0, ''));
    xhr.onabort = () => reject(new ApiError(-1, ''));
    xhr.send(form);
  });
  return { done, stop: () => xhr.abort() };
}
