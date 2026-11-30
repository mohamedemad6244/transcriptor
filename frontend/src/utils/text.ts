/** Text helpers for mixed Arabic/English transcripts. */

const ARABIC_LETTER = /[؀-ۿ]/g;
const LATIN_LETTER = /[A-Za-z]/g;

/** Mostly-Arabic text (English terms inside are fine) reads right to left. */
export function isRtl(text: string): boolean {
  const arabic = (text.match(ARABIC_LETTER) || []).length;
  const latin = (text.match(LATIN_LETTER) || []).length;
  return arabic > 0 && arabic >= latin;
}

/**
 * A segment can be a whole minute of speech. Show it as one sentence per line so it
 * can be read; the time stays on the segment because the API gives no per-sentence times.
 */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?؟])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}
