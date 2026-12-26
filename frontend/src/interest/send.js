import { DEMO } from '../api/client.js';

// Where the form is sent. The backend has no address for it yet. Two ways to turn it on:
//   1. add POST /public/interest to the backend (see Prompt 5 in START-HERE.md), or
//   2. set VITE_INTEREST_URL to another address that accepts JSON, for example an n8n webhook.
const URL_ = import.meta.env.VITE_INTEREST_URL || `${import.meta.env.VITE_API_URL || '/api'}/public/interest`;

// Works, or throws an error with a code: "closed" (not connected yet), "offline", "busy" or "failed".
export async function sendInterest(body) {
  if (DEMO) return new Promise((done) => setTimeout(done, 900));
  let res;
  try {
    res = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw Object.assign(new Error('offline'), { code: 'offline' });
  }
  if (res.ok) return;
  const code = [404, 405, 501].includes(res.status) ? 'closed' : res.status === 429 ? 'busy' : 'failed';
  throw Object.assign(new Error(code), { code });
}
export const validMail = (x) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x.trim());
