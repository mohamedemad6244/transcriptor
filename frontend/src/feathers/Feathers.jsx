import FeatherCanvas from './FeatherCanvas.jsx';
import data from './feather-data.json';
import { usePrefs } from '../app/prefs.jsx';

// A small wing on the corner of a box. It opens when the pointer or the keyboard reaches the box.
export const Wing = () => (
  <span aria-hidden="true" className="wing">
    {[0, 1, 2, 3, 4].map((i) => (
      <svg key={i} viewBox="-56 -18 104 32" style={{ '--i': i }}>
        <path d={data.feather} />
      </svg>
    ))}
  </span>
);

// Three floating feathers, for short waits.
export const Waiting = ({ children }) => (
  <p role="status" className="flex items-center gap-4 text-muted">
    <span aria-hidden="true" className="waiting">
      {[0, 1, 2].map((i) => (
        <svg key={i} viewBox="-56 -18 104 32" style={{ '--i': i }}>
          <path d={data.feather} />
        </svg>
      ))}
    </span>
    {children}
  </p>
);

// The feather animation with the person's language, theme and movement setting.
export function Flock(props) {
  const { lang, theme, lively } = usePrefs();
  return <FeatherCanvas lang={lang} theme={theme} still={lively !== 'on'} className="absolute inset-0 size-full" {...props} />;
}
