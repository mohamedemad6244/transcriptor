import { expect, test } from 'vitest';
import { groupTasks, health, insights, readDue, stateOf, whenSaid } from '../src/app/insight.js';
import { isoDate } from '../src/app/dates.js';

const MEETING = '2026-12-01T08:15:00'; // a Tuesday
const day = (n) => isoDate(Date.now() + n * 864e5);

test('words said in the meeting become the right date', () => {
  const list = {
    النهارده: '2026-12-01',
    'النهارده، كمحاولة للانتهاء': '2026-12-01',
    بكرة: '2026-12-02',
    'بعد بكرة': '2026-12-03',
    'يوم الخميس': '2026-12-03',
    الثلاثاء: '2026-12-08',
    'الأسبوع الجاي': '2026-12-08',
    today: '2026-12-01',
    'by Sunday': '2026-12-06',
  };
  for (const [words, date] of Object.entries(list)) expect(whenSaid(words, MEETING), words).toBe(date);
});
test('unclear words are never turned into a date', () => {
  for (const words of ['قريب', 'مش النهارده', 'كل خميس', 'later', '', null]) expect(whenSaid(words, MEETING), String(words)).toBe('');
  expect(whenSaid('بكرة', null)).toBe('');
});
test('the words are kept next to the date', () => {
  expect(readDue('بكرة', MEETING)).toEqual({ due: '2026-12-02', said: 'بكرة' });
  expect(readDue('قريب', MEETING)).toEqual({ due: 'قريب', said: 'قريب' });
  expect(readDue('2026-12-24', MEETING)).toEqual({ due: '2026-12-24', said: '' });
});
test('every task has one state, and the groups contain every task once', () => {
  const rows = [
    { task_id: '1', owner: 'A', due: day(-3) },
    { task_id: '2', owner: null, due: day(3) },
    { task_id: '3', owner: 'A', due: null },
    { task_id: '4', owner: 'B', due: day(0) },
    { task_id: '5', owner: null, due: day(-9), odoo_closed: true },
  ];
  expect(rows.map(stateOf)).toEqual(['late', 'nobody', 'nodate', 'ready', 'done']);
  expect(Object.values(health(rows)).reduce((a, b) => a + b)).toBe(rows.length);
  for (const by of ['state', 'person', 'meeting', 'due']) expect(groupTasks(rows, by).flatMap((g) => g.rows)).toHaveLength(rows.length);
  expect(insights({ tasks: rows })[0]).toMatchObject({ key: 'iLate', days: 3 });
});
