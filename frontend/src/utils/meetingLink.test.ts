import { describe, expect, it } from 'vitest';
import { parseMeetingLink } from './meetingLink';

describe('meeting links', () => {
  it.each([
    ['Google Meet', 'https://meet.google.com/abc-defg-hij?authuser=1'],
    ['Google Meet', 'https://meet.google.com/lookup/team'],
    ['Zoom', 'https://us02web.zoom.us/j/12345678901?pwd=a%2Bb'],
    ['Zoom', 'https://zoom.us/my/project'],
    ['Microsoft Teams', 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_123%40thread.v2/0?context=%7B%7D'],
    ['Microsoft Teams', 'https://teams.live.com/meet/123456789?p=abc'],
  ])('recognizes %s and keeps the entire link %s', (platform, href) => {
    expect(parseMeetingLink(' ' + href + ' ')).toEqual({ platform, href });
  });
  it.each([
    'http://zoom.us/j/123456789', 'https://zoom.us.example.org/j/123456789',
    'https://fakezoom.us/j/123456789', 'https://user@zoom.us/j/123456789',
    'https://zoom.us:8080/j/123456789', 'https://zoom.us/signin',
    'https://meet.google.com/', 'https://teams.microsoft.com/redirect',
    'javascript:alert(1)', 'https://[invalid/j/123456789',
  ])('rejects %s', value => expect(parseMeetingLink(value)).toBeNull());
});
