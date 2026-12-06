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
            className="mx-0.5 rounded bg-blue-50 px-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-500/25"
          >
            {part.slice(1, -1)}
          </button>
        ) : (
          <React.Fragment key={index}>
            {part.split(/\*\*(.+?)\*\*/g).map((piece, j) => (j % 2 === 1 ? <strong key={j}>{piece}</strong> : piece))}
          </React.Fragment>
        ),
      )}
    </>
  );
}
