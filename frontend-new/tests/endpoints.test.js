import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';

const calls = vi.hoisted(() => []);
vi.mock('../src/api/client.js', () => ({
  call: async (method, path) => (calls.push(`${method} ${path}`), {}),
  upload: (path) => (calls.push(`POST ${path}`), { done: Promise.resolve({}) }),
}));
vi.stubGlobal('location', { origin: 'http://localhost' });
const { api } = await import('../src/api/index.js');

// The API file of this repo, written by docs/api/export_api.py.
const spec = JSON.parse(readFileSync(new URL('../../docs/api/openapi.json', import.meta.url)));
const all = Object.entries(spec.paths).flatMap(([p, m]) => Object.keys(m).map((k) => `${k.toUpperCase()} ${p}`));

test('the app calls every endpoint, and no endpoint that does not exist', async () => {
  for (const fn of Object.values(api)) await Promise.resolve(fn('1', '2', [])).catch(() => {});
  const shape = (x) => new RegExp(`^${x.replace(/\{[^}]+\}/g, '[^/]+')}$`);
  const exact = (c) => all.includes(c) || all.some((x) => shape(x).test(c));
  expect(calls.filter((c) => !exact(c))).toEqual([]);
  expect(all.filter((x) => x !== 'GET /' && !calls.some((c) => c === x || (shape(x).test(c) && !all.includes(c))))).toEqual([]);
});
