import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { COUNT, WORDS } from '../src/copy/app.js';

const names = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();
const code = readdirSync('src', { recursive: true })
  .filter((f) => f.endsWith('.jsx') && !/^(landing|feathers)/.test(f))
  .map((f) => readFileSync(join('src', f), 'utf8'))
  .join('\n')
  .replace(/^\s*\/\/.*$/gm, '');

test('every text has Arabic and English, with the same names to fill in', () => {
  for (const [key, pair] of Object.entries(WORDS)) {
    expect(pair, key).toHaveLength(2);
    expect(
      pair.every((x) => x.trim()),
      key,
    ).toBe(true);
    expect(names(pair[0]), key).toEqual(names(pair[1]));
  }
});
test('every text the pages ask for exists', () => {
  const used = [...code.matchAll(/\bt\('(\w+)'/g)].map((m) => m[1]);
  expect(used.filter((k) => !WORDS[k])).toEqual([]);
  expect([...code.matchAll(/\bcount\('(\w+)'/g)].map((m) => m[1]).filter((k) => !COUNT[k])).toEqual([]);
});
test('no Arabic words are written inside a page', () => {
  // Allowed: names of languages, and the word for "speaker" in the check for unnamed speakers.
  const text = code
    .replace(/\/\/.*$/gm, '')
    .replaceAll('عربي', '')
    .replaceAll('متحدث', '')
    .replaceAll('؟', '')
    .replaceAll('،', '');
  expect(text.match(/[\u0621-\u064a]+/g)).toBeNull();
});
