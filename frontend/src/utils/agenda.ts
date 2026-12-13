import { parseMeetingLink } from './meetingLink';

export type View = 'Day' | 'Week' | 'Month';
export type CalendarEvent = { id: string; name: string; date: string; end?: string; links: string[] };
export type CalendarSource = 'google-calendar' | 'microsoft-calendar';
export const calendars: CalendarSource[] = ['google-calendar', 'microsoft-calendar'];
export const sourceName = (source: CalendarSource) => source === 'google-calendar' ? 'Google Calendar' : 'Outlook';

export function shift(day: Date, delta: number) {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + delta);
}

export function period(day: Date, mode: View) {
  const start = mode === 'Month' ? new Date(day.getFullYear(), day.getMonth(), 1)
    : shift(day, mode === 'Week' ? -day.getDay() : 0);
  const end = mode === 'Month' ? new Date(start.getFullYear(), start.getMonth() + 1, 1)
    : shift(start, mode === 'Week' ? 7 : 1);
  return { start, end };
}

export function localDate(value: string) {
  return new Date(value.length === 10 ? value + 'T00:00:00' : value);
}

export function occursOn(item: CalendarEvent, day: Date) {
  const start = localDate(item.date);
  const end = item.end && localDate(item.end);
  return start < shift(day, 1) && (end && end > start ? end > shift(day, 0) : start >= shift(day, 0));
}

export function joinLinks(item: CalendarEvent) {
  return [...new Set(item.links)].map(parseMeetingLink).filter(link => link !== null);
}

export function mergeEvents(lists: { source: CalendarSource; items: CalendarEvent[] }[]) {
  const result = new Map<string, CalendarEvent & { sources: CalendarSource[] }>();
  for (const {source, items} of lists) {
    for (const item of items) {
      const start = localDate(item.date).getTime();
      if (!Number.isFinite(start)) continue;
      const link = joinLinks(item)[0];
      const key = JSON.stringify([start, item.name, link?.href ?? [source, item.id]]);
      const existing = result.get(key);
      if (existing) {
        if (!existing.sources.includes(source)) existing.sources.push(source);
        existing.links = [...new Set([...existing.links, ...item.links])];
      } else result.set(key, {...item, sources: [source]});
    }
  }
  return [...result.values()].sort((a,b) => +localDate(a.date) - +localDate(b.date));
}
