import React from 'react';
import { TIME_PATTERN, parseTime } from '../../utils/time';

interface TimeLinksProps {
  text: string;
  onSeek: (seconds: number) => void;
}

// Shows text and turns every [mm:ss] into a button that jumps the player to that moment.
export default function TimeLinks({ text, onSeek }: TimeLinksProps) {
  const parts = text.split(TIME_PATTERN);
  return (
    <>
      {parts.map((part, index) =>
        /^\[.*\]$/.test(part) && index % 2 === 1 ? (
          <button
            key={index}
            type="button"
            dir="ltr"
            onClick={() => onSeek(parseTime(part.slice(1, -1)))}
            className="mx-0.5 rounded bg-indigo-50 px-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25"
          >
            {part.slice(1, -1)}
          </button>
        ) : (
          <React.Fragment key={index}>{part}</React.Fragment>
        ),
      )}
    </>
  );
}
