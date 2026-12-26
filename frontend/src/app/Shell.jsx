import { Suspense, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { api } from '../api/index.js';
import Passage, { pageKey } from './Passage.jsx';
import { usePrefs } from './prefs.jsx';
import { useSession } from './session.jsx';
import { useAction } from './toast.jsx';
import { Avatar, Button, ColourPicker, cx, Dialog, Icon, Input, Loading, Menu, Switch } from '../ui/index.jsx';

const NAV = [
  ['/today', 'today', 'navToday'],
  ['/meetings', 'meetings', 'navMeetings'],
  ['/calendar', 'today', 'navCalendar'],
  ['/tasks', 'tasks', 'navTasks'],
  ['/projects', 'projects', 'navProjects'],
  ['/ask', 'ask', 'navAsk'],
  ['/week', 'week', 'navWeek'],
  ['/team', 'team', 'navTeam'],
  ['/settings', 'settings', 'navSettings'],
];
const PHONE = [NAV[0], NAV[1], ['/meetings/new', 'plus', 'navNew'], NAV[3], ['/ask', 'ask', 'navAskShort']];
const isOn = (path, to) =>
  to === '/meetings'
    ? path.startsWith(to) && path !== '/meetings/new'
    : to === '/ask'
      ? ['/ask', '/search'].includes(path)
      : path.startsWith(to);

export default function Shell() {
  const { t, lang, setLang, theme, setTheme, lively, setLively } = usePrefs();
  const { user, access, can, signOut, switchTo } = useSession();
  const nav = NAV.filter(([to]) => to !== '/team' || can('people') || can('departments') || can('roles'));
  const [run] = useAction();
  const [adding, setAdding] = useState(false);
  const { pathname } = useLocation();
  const main = useRef(null);
  const seen = useRef(pathname);
  // The meeting page needs the room, so its menu shows icons only.
  const slim = /^\/meetings\/(?!new$)/.test(pathname);

  useEffect(() => {
    if (seen.current === pathname) return;
    seen.current = pathname;
    scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  const spaces = [
    ...access.workspaces.map((w) => ({
      label: w.name,
      dot: w.color,
      on: w.id === access.workspace.id,
      onClick: () => w.id !== access.workspace.id && run(() => switchTo(w.id)),
    })),
    ...(can('newWorkspace') ? [{ label: t('newWorkspace'), icon: 'plus', onClick: () => setAdding(true) }] : []),
  ];
  const mine = [
    { label: t('myAccount'), icon: 'team', to: '/settings/account' },
    { label: t('otherLanguage'), icon: 'language', onClick: () => setLang(lang === 'ar' ? 'en' : 'ar') },
    { label: t(theme === 'dark' ? 'lightMode' : 'darkMode'), icon: 'sun', onClick: () => setTheme(theme === 'dark' ? 'light' : 'dark') },
    {
      label: t(lively === 'on' ? 'stopMovement' : 'startMovement'),
      icon: 'send',
      onClick: () => setLively(lively === 'on' ? 'off' : 'on'),
    },
    { label: t('signOut'), icon: 'exit', onClick: signOut },
  ];
  const at = nav.findIndex(([to]) => isOn(pathname, to));
  const wide = slim ? 'hidden' : 'hidden xl:block';

  return (
    <div data-app className="aurora flex min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-(--z-toast) focus:rounded-md focus:bg-card focus:px-4 focus:py-2"
      >
        {t('skip')}
      </a>

      <aside
        className={cx(
          'print:hidden sticky top-0 z-(--z-nav) hidden h-dvh shrink-0 flex-col gap-1 bg-nav px-3 py-5 text-nav-text md:flex',
          slim ? 'w-18' : 'w-18 xl:w-64 xl:px-4',
        )}
      >
        <NavLink
          to="/today"
          aria-label={t('home')}
          className={cx('mb-4 flex', slim ? 'justify-center' : 'justify-center xl:justify-start xl:px-3')}
        >
          <img src="/brand/symbol-white.svg" alt="" className={cx('h-10', !slim && 'xl:hidden')} />
          <img
            src={lang === 'ar' ? '/brand/lockup-arabic-white.svg' : '/brand/lockup-english-white.svg'}
            alt=""
            className={cx('h-13', slim ? 'hidden' : 'hidden xl:block')}
          />
        </NavLink>
        <div className={cx('mb-3', slim ? 'hidden' : 'hidden xl:block')}>
          <Menu
            align="start"
            items={spaces}
            trigger={(p) => (
              <button
                type="button"
                className="flex h-12 w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-nav-text/50 px-3 font-semibold text-white hover:bg-white/10 focus-visible:outline-white"
                {...p}
              >
                <span className="truncate">{access.workspace.name || t('workspace')}</span>
                <Icon name="down" />
              </button>
            )}
          />
        </div>
        <nav aria-label={t('mainMenu')} className="relative flex flex-col gap-1">
          {at >= 0 && <span aria-hidden="true" className="nav-light h-12 xl:h-11" style={{ '--at': at }} />}
          {nav.map(([to, icon, key]) => {
            const on = isOn(pathname, to);
            return (
              <NavLink
                key={to}
                to={to}
                title={t(key)}
                aria-label={t(key)}
                aria-current={on ? 'page' : undefined}
                className={cx(
                  'nav-item relative flex h-12 items-center gap-3 rounded-md px-3 no-underline focus-visible:outline-white xl:h-11',
                  on ? 'font-semibold text-white' : 'text-nav-text hover:bg-white/6 hover:text-white',
                )}
              >
                <Icon name={icon} size={24} accent="#f2b84b" />
                <span className={wide}>{t(key)}</span>
              </NavLink>
            );
          })}
        </nav>
        <div className="mt-auto">
          <Menu
            up
            align="start"
            items={mine}
            trigger={(p) => (
              <button
                type="button"
                aria-label={t('myMenu', { name: user.display_name })}
                className="flex w-full cursor-pointer items-center gap-3 rounded-md p-1 text-start text-white hover:bg-white/10 focus-visible:outline-white xl:p-2"
                {...p}
              >
                <Avatar name={user.display_name || user.username} size={40} className="bg-[#f2b84b] text-night!" />
                <span className={cx('min-w-0', wide)}>
                  <span className="block truncate font-semibold leading-[22px]">{user.display_name || user.username}</span>
                  <span className="block truncate text-sm/[22px] text-nav-text">{access.role}</span>
                </span>
              </button>
            )}
          />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-[calc(76px+env(safe-area-inset-bottom))] md:pb-0">
        <header className="print:hidden sticky top-0 z-(--z-nav) flex h-14 items-center justify-between bg-nav px-4 md:hidden">
          <NavLink to="/today" aria-label={t('home')} className="flex h-11 items-center focus-visible:outline-white">
            <img src="/brand/symbol-white.svg" alt="" className="h-9" />
          </NavLink>
          <Menu
            items={[
              ...nav.filter((x) => !PHONE.includes(x) && x[0] !== '/ask').map(([to, icon, key]) => ({ label: t(key), icon, to })),
              ...(access.workspaces.length > 1 ? spaces.filter((s) => s.dot && !s.on) : []),
              ...mine.slice(1),
            ]}
            trigger={(p) => (
              <button type="button" aria-label={t('more')} className="cursor-pointer rounded-full p-0.5 focus-visible:outline-white" {...p}>
                <Avatar name={user.display_name || user.username} size={40} className="bg-[#f2b84b] text-night!" />
              </button>
            )}
          />
        </header>
        <main id="main" ref={main} tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
          <Passage />
          <Suspense
            fallback={
              <div className="mx-auto w-full max-w-[960px] p-6 lg:p-10">
                <Loading />
              </div>
            }
          >
            <div key={pageKey(pathname)} className="appear flex min-w-0 flex-1 flex-col">
              <Outlet />
            </div>
          </Suspense>
        </main>
      </div>

      <nav
        aria-label={t('mainMenu')}
        className="print:hidden fixed inset-x-0 bottom-0 z-(--z-nav) grid grid-cols-5 bg-nav px-1 pt-2 pb-[calc(12px+env(safe-area-inset-bottom))] md:hidden"
      >
        {PHONE.map(([to, icon, key]) => {
          const on = pathname === to || (to !== '/meetings/new' && isOn(pathname, to));
          return (
            <NavLink
              key={to}
              to={to}
              aria-current={on ? 'page' : undefined}
              className={cx(
                'flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-md text-[13px]/5 no-underline focus-visible:outline-white',
                on ? 'font-semibold text-white' : 'text-nav-text',
              )}
            >
              <Icon name={icon} size={24} accent="#f2b84b" />
              {t(key)}
            </NavLink>
          );
        })}
      </nav>
      {adding && <NewWorkspace onClose={() => setAdding(false)} />}
    </div>
  );
}

function NewWorkspace({ onClose }) {
  const { t } = usePrefs();
  const { reload } = useSession();
  const [run, busy] = useAction();
  const [name, setName] = useState('');
  const [color, setColor] = useState('#0b4f4e');
  const [teams, setTeams] = useState(true);
  return (
    <Dialog
      title={t('newWorkspace')}
      intro={t('newWorkspaceText')}
      onClose={onClose}
      onSubmit={async () => {
        if (!name.trim()) return;
        const ok = await run(async () => {
          await api.addWorkspace({ name: name.trim(), color, with_departments: teams });
          await reload();
        }, t('workspaceMade'));
        if (ok) onClose();
      }}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" kind="main" busy={!!busy} disabled={!name.trim()}>
            {t('create')}
          </Button>
        </>
      }
    >
      <Input label={t('workspaceName')} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus />
      <ColourPicker value={color} onChange={setColor} />
      <Switch label={t('withDepartments')} help={t('withDepartmentsText')} checked={teams} onChange={(e) => setTeams(e.target.checked)} />
    </Dialog>
  );
}
