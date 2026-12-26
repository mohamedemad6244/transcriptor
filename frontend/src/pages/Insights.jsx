import { Link } from 'react-router-dom';
import { usePrefs } from '../app/prefs.jsx';
import { Icon, Panel, Tile } from '../ui/index.jsx';

const LOOK = { danger: 'danger', warning: 'amber', success: 'teal', neutral: 'plain' };

// Short sentences about what needs the person, each with one thing to do.
export default function Insights({ items, max = 4, className }) {
  const { t, count, number } = usePrefs();
  const list = items.slice(0, max);
  return (
    <Panel icon="warn" tone="amber" title={t('insights')} text={t('insightsText')} className={className}>
      {list.length ? (
        <ul className="-mb-2 flex flex-col">
          {list.map((x) => (
            <li key={x.key}>
              <Link
                to={x.to}
                className="group -mx-2 flex min-h-14 items-center gap-3 rounded-md px-2 py-1.5 text-ink no-underline hover:bg-selected"
              >
                <Tile icon={x.icon} tone={LOOK[x.tone]} />
                <span className="min-w-0 flex-1 text-pretty">
                  {t(x.key, {
                    count: x.count && count(...x.count),
                    days: x.days && count('day', x.days),
                    n: x.n && number(x.n),
                    total: x.total && number(x.total),
                    name: x.name && `\u2068${x.name}\u2069`,
                  })}
                </span>
                <span className="flex items-center gap-1 text-sm font-semibold whitespace-nowrap text-link max-sm:sr-only">
                  {t(x.go)}
                  <Icon name="back" size={16} accent="currentColor" className="ltr:rotate-0 rtl:rotate-180" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">{t('allGood')}</p>
      )}
    </Panel>
  );
}
