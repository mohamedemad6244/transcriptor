import { usePrefs } from '../app/prefs.jsx';
import { Flock } from '../feathers/Feathers.jsx';
import { H1 } from '../ui/index.jsx';

// The top of the Today page: the falcon is as complete as the open tasks are clear.
// ready and total are undefined while loading, so the feathers fly until the numbers arrive.
export default function Hero({ title, intro, ready, total, say, auto, actions }) {
  const { t, number } = usePrefs();
  const known = total !== undefined;
  return (
    <section className="hero neon">
      <Flock scene="desk" step={known ? (total ? 0.5 + 0.5 * (ready / total) : 1) : 0.05} say={say} auto={auto} />
      <div className="relative flex flex-col items-start gap-5 sm:max-w-[52%]">
        <div>
          <H1 className="text-3xl/12! text-white sm:text-4xl/14!">
            <bdi>{title}</bdi>
          </H1>
          <div className="text-nav-text">{intro}</div>
        </div>
        {known && total > 0 && (
          <div className="flex w-full max-w-80 flex-col gap-2">
            <p className="text-white">{t(ready === total ? 'allClear' : 'someClear', { n: number(ready), total: number(total) })}</p>
            <div aria-hidden="true" className="hero-bar">
              <i style={{ width: `${(ready / total) * 100}%` }} />
            </div>
            <p className="text-sm/[22px] text-nav-text">{t('clearMeans')}</p>
          </div>
        )}
        {actions}
      </div>
    </section>
  );
}
