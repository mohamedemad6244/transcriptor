import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  BookOpen, CircleHelp, Newspaper, Sparkles, Wallet, ChevronRight, FolderKanban, KanbanSquare, Languages, LayoutDashboard, LogOut, Menu, Moon, Search, Settings, Sun, Users, X,
} from 'lucide-react';
import { User } from '../../types';
import { useI18n } from '../../i18n';
import CommandPalette from './CommandPalette';
import AccountModal from './AccountModal';
import WorkspaceSwitcher from './WorkspaceSwitcher';
import { useAccess } from '../../services/access';

interface AppShellProps {
  user: User;
  motion: boolean;
  onLogout: () => void;
  children: React.ReactNode;
  onNotify?: (message: string) => void;
}

const roleLabel: Record<string, string> = { admin: 'Admin', manager: 'Manager', member: 'Member' };

function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('tr-theme', dark ? 'dark' : 'light');
    } catch {
      /* ignore */
    }
  }, [dark]);
  return { dark, toggle: () => setDark((d) => !d) };
}

export interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  group: string;
  adminOnly?: boolean;
  end?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', group: 'Workspace', label: 'Overview', icon: <LayoutDashboard size={17} />, end: true },
  { to: '/meetings', group: 'Workspace', label: 'Meeting library', icon: <BookOpen size={17} /> },
  { to: '/calendar', group: 'Workspace', label: 'My calendar', icon: <CalendarDays size={17} /> },
  { to: '/projects', group: 'Workspace', label: 'Projects', icon: <FolderKanban size={17} /> },
  { to: '/tasks', group: 'Workspace', label: 'Task board', icon: <KanbanSquare size={17} /> },
  { to: '/gaps', group: 'Workspace', label: 'Requirement gaps', icon: <CircleHelp size={17} /> },
  { to: '/ask', group: 'Insights', label: 'Project Ask', icon: <Sparkles size={17} /> },
  { to: '/digest', group: 'Insights', label: 'Weekly digest', icon: <Newspaper size={17} /> },
  { to: '/search', group: 'Insights', label: 'Search', icon: <Search size={17} /> },
  { to: '/users', group: 'Manage', label: 'Team', icon: <Users size={17} />, adminOnly: true },
  { to: '/settings', group: 'Manage', label: 'Settings', icon: <Settings size={17} /> },
  { to: '/analytics', group: 'Manage', label: 'Usage & analytics', icon: <Wallet size={17} /> },
];

export default function AppShell({ user, motion, onLogout, children, onNotify }: AppShellProps) {
  const { dark, toggle } = useTheme();
  const { t, lang, setLang } = useI18n();
  const { pathname } = useLocation();
  const [mobileNav, setMobileNav] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!mobileNav) return;
    drawer.current?.showModal();
    const desktop = window.matchMedia('(min-width: 50.0625rem)');
    const closeOnDesktop = () => { if (desktop.matches) setMobileNav(false); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [mobileNav]);
  useEffect(() => { setMobileNav(false); }, [pathname]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMobileNav(false);
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const { can, me } = useAccess();
  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || can('team.view'));

  const navLink = (item: NavItem) => (
    <NavLink
      key={item.to}
      onClick={() => setMobileNav(false)}
      to={item.to}
      end={item.end}
      className={({ isActive }) => `nav-item ${isActive ? 'nav-item-active' : ''}`}
    >
      {item.icon}
      <span className="whitespace-nowrap">{t(item.label)}</span>
    </NavLink>
  );

  const toggleLang = () => setLang(lang === 'ar' ? 'en' : 'ar');

  const utilityButtons = (
    <>
      <button onClick={toggleLang} title={t('Switch language')}
        className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-neutral-200 px-2.5 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800">
        <Languages className="h-4 w-4 shrink-0" />
        {lang === 'ar' ? 'English' : 'العربية'}
      </button>
      <button onClick={onLogout} title={t('Sign out')} className="icon-btn inline-flex h-8 w-8 items-center justify-center !p-0 hover:text-red-600 dark:hover:text-red-400">
        <LogOut className="h-4 w-4" />
      </button>
    </>
  );

  const name = user.display_name || user.username;
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  const openAccount = () => { setMobileNav(false); setAccountOpen(true); };
  const avatar = <span className="studio-avatar">{initials}</span>;
  const sidebar = <>
    <Link className="studio-brand" to="/" onClick={() => setMobileNav(false)}>
      <img src={'/brand/lockup-horizontal' + (dark ? '-night' : '') + '.svg'} alt="MeetScribe" />
    </Link>
    <WorkspaceSwitcher />
    <nav className="studio-navigation">
      {['Workspace', 'Insights', 'Manage'].map(group => <div key={group}>
        <p className="workspace-kicker">{t(group)}</p>
        {visibleNav.filter(item => item.group === group).map(navLink)}
      </div>)}
    </nav>
    <div className="studio-account"><button type="button" onClick={openAccount} title={t('My account')}>
      {avatar}<span className="min-w-0 text-start"><strong className="block truncate">{name}</strong><small>{me?.role.name || t(roleLabel[user.role])}</small></span>
    </button><div className="flex items-center justify-between">{utilityButtons}</div></div>
  </>;

  return (
    <div className="workspace-shell min-h-screen workspace:ps-[var(--workspace-sidebar)]" data-motion={motion ? 'on' : 'off'}>
      <aside className="studio-sidebar fixed inset-y-0 start-0 z-20 hidden w-[var(--workspace-sidebar)] flex-col workspace:flex">{sidebar}</aside>
      <header className="studio-topbar sticky top-0 z-20">
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <button type="button" aria-label={t('Navigation')} aria-expanded={mobileNav} aria-controls="mobile-navigation" onClick={() => setMobileNav(!mobileNav)} className="icon-btn workspace:hidden"><Menu size={19}/></button>
          <span className="hidden text-[var(--workspace-muted)] sm:inline">MeetScribe</span><ChevronRight size={13} className="hidden rtl:rotate-180 sm:block"/>
          {pathname.startsWith('/meetings/') ? <Link to="/meetings" className="truncate font-bold">{t('Meeting library')}</Link> :
            <strong className="truncate">{t(visibleNav.find(item => item.to === pathname)?.label || 'Overview')}</strong>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={() => setPaletteOpen(true)} aria-keyshortcuts="Control+K Meta+K" aria-label={t('Jump to...')} title={t('Jump to...') + ' (Ctrl K)'} className="icon-btn"><Search size={18} /></button>
          <button onClick={toggle} aria-pressed={dark} aria-label={dark ? t('Switch to light mode') : t('Switch to dark mode')} className="icon-btn">{dark ? <Sun size={18}/> : <Moon size={18}/>}</button>
          <button type="button" onClick={openAccount} title={t('My account')} aria-label={t('My account') + ' · ' + name}>{avatar}</button>
        </div>
      </header>

      {mobileNav && <dialog ref={drawer} id="mobile-navigation" aria-label={t('Navigation')}
        onClose={() => setMobileNav(false)} onClick={e => { if (e.target === e.currentTarget) setMobileNav(false); }}
        className="studio-sidebar fixed inset-y-0 start-0 m-0 h-dvh max-h-dvh w-[min(85vw,19rem)] max-w-none backdrop:bg-slate-950/60">
        <div className="relative flex h-full flex-col">
          <button onClick={() => setMobileNav(false)} aria-label={t('Close')} className="icon-btn absolute end-3 top-6"><X size={18} /></button>
          {sidebar}
        </div>
      </dialog>}
      <main className="mx-auto w-full max-w-[1570px] px-4 py-6 sm:px-6 workspace:px-[clamp(1.5rem,3vw,3.375rem)]">
        <div key={pathname} className="workspace-page">{children}</div>
        <footer className="mt-[60px] flex flex-wrap items-center gap-2 text-xs text-[var(--workspace-muted)]">
          <img src="/brand/mark.svg" width="18" height="18" alt="" /> MeetScribe <span aria-hidden="true">·</span> {t('Meeting workspace')}
          <span className="basis-full text-xs">
          {t('Summaries and analysis are generated from the transcript. Review the transcript before acting on any decision or task.')}
          </span>
        </footer>
      </main>

      {accountOpen && <AccountModal user={user} onClose={() => setAccountOpen(false)} onSaved={(m) => onNotify?.(m)} />}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} items={visibleNav} />
    </div>
  );
}
