import { api } from '../api/index.js';
import { orElse } from './hooks.js';

// The person's own calendar between two moments, from every app they connected.
export async function readAgenda(start, end, refresh = false) {
  // Only the two calendar apps have an agenda; the others hold recordings.
  const apps = (await api.platforms()).filter((p) => p.connected && p.calendar);
  const all = await Promise.all(apps.map((p) => orElse(api.agenda(p.provider, start.toISOString(), end.toISOString(), refresh), null)));
  return {
    apps: apps.length,
    // One app can fail while the others still show their events.
    failed: apps.filter((_, i) => all[i] === null).map((p) => p.name),
    events: all
      .flat()
      .filter(Boolean)
      .sort((a, b) => new Date(a.start) - new Date(b.start)),
  };
}
export const startOfDay = (shift = 0) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + shift);
  return d;
};
