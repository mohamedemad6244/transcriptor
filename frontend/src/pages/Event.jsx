import { usePrefs } from '../app/prefs.jsx';
import { Button, Meta } from '../ui/index.jsx';

// One calendar event, on Today and on the calendar page.
export default function Event({ event: e }) {
  const { t, clock, count } = usePrefs();
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line py-3">
      <b className="w-20 shrink-0 text-link">{clock(e.start)}</b>
      <div className="min-w-0 flex-1 basis-40">
        <b dir="auto" className="block">
          {e.title}
        </b>
        <Meta parts={[e.place, e.people && count('person', e.people)]} />
      </div>
      {/^https?:\/\//.test(e.link) && (
        <Button kind="quiet" href={e.link} target="_blank" rel="noreferrer">
          {t('join')}
        </Button>
      )}
    </li>
  );
}
