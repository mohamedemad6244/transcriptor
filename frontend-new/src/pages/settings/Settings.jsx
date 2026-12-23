import { NavLink, useParams } from 'react-router-dom';
import { usePrefs } from '../../app/prefs.jsx';
import { useSession } from '../../app/session.jsx';
import { cx, Page, useShown } from '../../ui/index.jsx';
import Account from './Account.jsx';
import Apps from './Apps.jsx';
import Glossary from './Glossary.jsx';
import Odoo from './Odoo.jsx';
import System from './System.jsx';
import Workspace from './Workspace.jsx';

const PARTS = {
  account: ['myAccount', Account],
  workspace: ['workspace', Workspace, 'workspace'],
  odoo: ['odooConnection', Odoo, 'odoo'],
  apps: ['connectedApps', Apps],
  glossary: ['glossary', Glossary],
  system: ['system', System, 'system'],
};

export default function Settings() {
  const { t } = usePrefs();
  const { tab } = useParams();
  const { can } = useSession();
  const mine = Object.entries(PARTS).filter(([, [, , need]]) => !need || can(need));
  const row = useShown(tab);
  const [, Part] = mine.find(([id]) => id === tab)?.[1] ?? PARTS.account;
  return (
    <Page title={t('navSettings')}>
      <div className="grid items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10">
        <nav
          ref={row}
          aria-label={t('navSettings')}
          className="flex gap-1 overflow-x-auto max-lg:-mx-4 max-lg:border-b max-lg:border-line max-lg:px-4 lg:sticky lg:top-10 lg:flex-col"
        >
          {mine.map(([id, [key]]) => (
            <NavLink
              key={id}
              to={`/settings/${id}`}
              replace
              className={({ isActive }) =>
                cx(
                  'flex h-11 items-center px-3 whitespace-nowrap no-underline outline-offset-[-2px] lg:rounded-md',
                  isActive ? 'font-semibold text-ink max-lg:border-b-3 max-lg:border-action lg:bg-selected' : 'text-muted hover:text-ink',
                )
              }
            >
              {t(key)}
            </NavLink>
          ))}
        </nav>
        <div className="flex max-w-[720px] min-w-0 flex-col gap-6">
          <Part />
        </div>
      </div>
    </Page>
  );
}
