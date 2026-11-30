import { describe, expect, it } from 'vitest';
import { isRtl, splitSentences } from './text';
import { formatTime, parseTime } from './time';
import { translate } from '../i18n';
import { ar } from '../i18n/ar';

describe('isRtl', () => {
  it('treats mostly-Arabic lines with English terms as right-to-left', () => {
    expect(isRtl('الـ webhook شغال على Odoo دلوقتي')).toBe(true);
  });
  it('keeps English lines left-to-right', () => {
    expect(isRtl('We need the API today')).toBe(false);
    expect(isRtl('')).toBe(false);
  });
});

describe('splitSentences', () => {
  it('splits on Latin and Arabic sentence ends', () => {
    expect(splitSentences('تمام. ماشي؟ ok! done')).toEqual(['تمام.', 'ماشي؟', 'ok!', 'done']);
  });
  it('drops empty pieces', () => {
    expect(splitSentences('  ')).toEqual([]);
  });
});

describe('time', () => {
  it('formats and parses both ways', () => {
    expect(formatTime(83)).toBe('01:23');
    expect(formatTime(3725)).toBe('1:02:05');
    expect(parseTime('1:02:05')).toBe(3725);
  });
});

describe('translate', () => {
  it('returns Arabic when available and English otherwise', () => {
    expect(translate('ar', 'Meetings')).toBe('الاجتماعات');
    expect(translate('en', 'Meetings')).toBe('Meetings');
    expect(translate('ar', 'A key nobody translated')).toBe('A key nobody translated');
  });
  it('fills placeholders in both languages', () => {
    expect(translate('en', '{n} results', { n: 4 })).toBe('4 results');
    expect(translate('ar', 'Page {page} of {pages}', { page: 2, pages: 5 })).toBe('صفحة 2 من 5');
  });
  it('keeps every placeholder of the English text in the Arabic text', () => {
    for (const [english, arabic] of Object.entries(ar)) {
      const wanted = (english.match(/\{\w+\}/g) || []).filter((p) => p !== '{n}').sort();
      const got = (arabic.match(/\{\w+\}/g) || []).filter((p) => p !== '{n}').sort();
      expect(got, `placeholders in "${english}"`).toEqual(wanted);
    }
  });
});
