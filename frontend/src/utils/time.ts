export function formatTime(seconds: number): string {
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

// "05:30" or "1:05:30" -> seconds
export function parseTime(label: string): number {
  const parts = label.split(':').map(Number);
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

export const TIME_PATTERN = /(\[(?:\d{1,2}:)?\d{1,2}:\d{2}\])/g;
