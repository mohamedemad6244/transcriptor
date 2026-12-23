import { expect, test } from 'vitest';
import { access, permissionGroups, searchHits } from '../src/api/shapes.js';
import { canDo, NEEDS } from '../src/app/can.js';

const member = { role: 'member' };

test('an admin sees everything', () => {
  for (const what of Object.keys(NEEDS)) expect(canDo({ role: 'admin' }, null, what)).toBe(true);
});
test('a normal member sees no admin parts, also when the answer is empty or late', () => {
  for (const a of [null, {}, access({}), access({ role: 'member', permissions: { 'meetings.create': true } })])
    for (const what of Object.keys(NEEDS)) expect(canDo(member, a, what), what).toBe(false);
});
test('one permission opens only its own part', () => {
  const a = access({ permissions: ['roles.manage'] });
  expect(canDo(member, a, 'roles')).toBe(true);
  expect(canDo(member, a, 'system')).toBe(false);
});
test('"none" and false are not permissions', () => {
  expect(canDo(member, access({ permissions: { 'roles.manage': 'none', 'settings.manage': false } }), 'roles')).toBe(false);
});
test('permissions are read from a list, a map or groups', () => {
  const keys = (r) => permissionGroups(r).flatMap((g) => g.items.map((x) => x.key));
  expect(keys(['a', 'b'])).toEqual(['a', 'b']);
  expect(keys({ a: 'First', b: 'Second' })).toEqual(['a', 'b']);
  expect(keys({ groups: [{ label: 'G', permissions: [{ key: 'a' }] }] })).toEqual(['a']);
});
test('search answers are read from one list or from groups', () => {
  expect(searchHits([{ meeting_id: 'm', text: 'x' }])).toHaveLength(1);
  expect(searchHits({ meetings: [{ meeting_id: 'm' }], transcript: [{ meeting_id: 'm', text: 'y' }] })).toHaveLength(2);
});
