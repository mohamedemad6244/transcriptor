import { NavLink, useParams } from 'react-router-dom';
import { usePrefs } from '../../app/prefs.jsx';
import { useSession } from '../../app/session.jsx';
import { cx, Icon, Page, useShown } from '../../ui/index.jsx';
import Account from './Account.jsx';
import Apps from './Apps.jsx';
import Glossary from './Glossary.jsx';
import Odoo from './Odoo.jsx';
import System from './System.jsx';
import Workspace from './Workspace.jsx';

// group: [id, name, short text, icon, page, who may see it]
const GROUPS = [
  [
    'forMe',
    [
      ['account', 'myAccount', 'accountHint', 'team', Account],
      ['apps', 'connectedApps', 'appsHint', 'today', Apps],
    ],
  ],
  [
    'forWorkspace',
    [
      ['workspace', 'workspace', 'workspaceHint', 'projects', Workspace, 'workspace'],
      ['odoo', 'odooConnection', 'odooHint', 'send', Odoo, 'odoo'],
      ['glossary', 'glossary', 'glossaryHint', 'language', Glossary],
    ],
  ],
  ['forServer', [['system', 'system', 'systemHint', 'settings', System, 'system']]],
];

export default function Settings() {
  const { t } = usePrefs();
  const { tab } = useParams();
  const { can } = useSession();
  const groups = GROUPS.map(([name, parts]) => [name, parts.filter((p) => !p[5] || can(p[5]))]).filter(([, parts]) => parts.length);
  const row = useShown(tab);
  const all = groups.flatMap(([, parts]) => parts);
  const [, name, hint, icon, Part] = all.find(([id]) => id === tab) ?? all[0];
  return (
    <Page icon="settings" title={t('navSettings')} intro={t('settingsIntro')}>
      <div className="grid items-start gap-5 lg:grid-cols-[268px_minmax(0,1fr)]">
        <nav
          ref={row}
          aria-label={t('navSettings')}
          className="glass flex gap-1 overflow-x-auto rounded-lg border border-line p-2.5 [scrollbar-width:none] lg:sticky lg:top-6 lg:flex-col lg:gap-4"
        >
          {groups.map(([group, parts]) => (
            <div key={group} className="flex shrink-0 gap-1 lg:flex-col">
              <h2 className="px-2 pb-1 text-sm font-semibold text-muted max-lg:hidden">{t(group)}</h2>
              {parts.map(([id, key, text, sign]) => (
                <NavLink
                  key={id}
                  to={`/settings/${id}`}
                  replace
                  aria-label={t(key)}
                  className={({ isActive }) =>
                    cx(
                      'flex min-h-11 items-center gap-3 rounded-md px-2 py-1.5 whitespace-nowrap text-ink no-underline outline-offset-[-2px] transition-colors duration-150',
                      isActive ? 'bg-selected' : 'hover:bg-selected',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={cx(
                          'inline-flex size-9 shrink-0 items-center justify-center rounded-md',
                          isActive ? 'tile' : 'bg-selected text-link',
                        )}
                      >
                        <Icon name={sign} accent={isActive ? 'currentColor' : undefined} />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-semibold">{t(key)}</span>
                        <span className="block truncate text-sm/5 text-muted max-lg:hidden">{t(text)}</span>
                      </span>
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="flex max-w-[860px] min-w-0 flex-col gap-5">
          <header className="hero flex min-h-24 items-center gap-4 px-6 py-5 text-white">
            <Icon name={icon} size={34} accent="#f2b84b" />
            <div className="relative">
              <h2 className="font-display text-xl/8 font-bold">{t(name)}</h2>
              <p className="text-nav-text">{t(hint)}</p>
            </div>
          </header>
          <Part />
        </div>
      </div>
    </Page>
  );
}
