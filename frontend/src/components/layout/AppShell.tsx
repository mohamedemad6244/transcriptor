import React, { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  AudioLines, Command, FolderKanban, KanbanSquare, Languages, LayoutDashboard, LogOut, Moon, Search, Settings, Sun, Users,
} from 'lucide-react';
import { User } from '../../types';
import { useI18n } from '../../i18n';
import CommandPalette from './CommandPalette';
import AccountModal from './AccountModal';

interface AppShellProps {
  user: User;
  onLogout: () => void;
  children: React.ReactNode;
  onNotify?: (message: string) => void;
}

const roleLabel: Record<string, string> = { admin: 'Admin', manager: 'Manager', member: 'Member' };

function useTheme() {
  const [dark, setDark] = useState(() => {
    try {
      const saved = localStorage.getItem('tr-theme');
      if (saved) return saved === 'dark';
    } catch {
      /* ignore */
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });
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
  adminOnly?: boolean;
  end?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
  { to: '/meetings', label: 'Meetings', icon: <AudioLines className="h-4 w-4" /> },
  { to: '/projects', label: 'Projects', icon: <FolderKanban className="h-4 w-4" /> },
  { to: '/search', label: 'Search', icon: <Search className="h-4 w-4" /> },
  { to: '/tasks', label: 'Tasks', icon: <KanbanSquare className="h-4 w-4" /> },
  { to: '/users', label: 'Users', icon: <Users className="h-4 w-4" />, adminOnly: true },
  { to: '/settings', label: 'Settings', icon: <Settings className="h-4 w-4" />, adminOnly: true },
];

export default function AppShell({ user, onLogout, children, onNotify }: AppShellProps) {
  const { dark, toggle } = useTheme();
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || user.role === 'admin');

  const navLink = (item: NavItem) => (
    <NavLink
      key={item.to}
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
      <button onClick={toggle} title={dark ? t('Switch to light mode') : t('Switch to dark mode')} className="icon-btn h-8 w-8 !p-0 inline-flex items-center justify-center">
        {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>
      <button onClick={onLogout} title={t('Sign out')} className="icon-btn inline-flex h-8 w-8 items-center justify-center !p-0 hover:text-red-600 dark:hover:text-red-400">
        <LogOut className="h-4 w-4" />
      </button>
    </>
  );

  return (
    <div className="min-h-screen lg:ps-60">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 start-0 z-20 hidden w-60 flex-col border-e border-neutral-200/80 bg-white/85 backdrop-blur-xl dark:border-neutral-800 dark:bg-neutral-900/85 lg:flex">
        <button
          onClick={() => navigate('/')}
          className="flex h-14 items-center gap-2.5 border-b border-neutral-200 px-4 font-semibold text-neutral-900 dark:border-neutral-800 dark:text-neutral-100"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
            <AudioLines className="h-4 w-4" />
          </span>
          MeetScribe
        </button>

        <div className="px-3 pt-3">
          <button
            onClick={() => setPaletteOpen(true)}
            className="flex w-full items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-500 hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-400"
          >
            <Command className="h-3.5 w-3.5" />
            <span className="flex-1 text-start">{t('Jump to...')}</span>
            <kbd className="rounded border border-neutral-200 px-1.5 text-[10px] dark:border-neutral-700">Ctrl K</kbd>
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">{visibleNav.map(navLink)}</nav>

        <div className="border-t border-neutral-200 p-3 dark:border-neutral-800">
          <button onClick={() => setAccountOpen(true)} title={t('My account')} className="flex w-full items-center gap-2 rounded-lg px-1 py-1.5 text-start hover:bg-neutral-100 dark:hover:bg-neutral-800">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-sm font-semibold text-white">
              {(user.display_name || user.username).slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">{user.display_name}</p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">{t(roleLabel[user.role] || user.role)} · {t('My account')}</p>
            </div>
          </button>
          <div className="mt-2 flex items-center justify-between gap-1 border-t border-neutral-100 pt-2 dark:border-neutral-800">{utilityButtons}</div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 border-b border-neutral-200 bg-white/90 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/90 lg:hidden">
        <div className="flex h-14 items-center gap-1 px-3">
          <span className="me-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <AudioLines className="h-4 w-4" />
          </span>
          <nav className="flex flex-1 items-center gap-1 overflow-x-auto">{visibleNav.map(navLink)}</nav>
          {utilityButtons}
        </div>
      </div>

      <main className="mx-auto w-full max-w-[1680px] px-4 py-6 sm:px-6 lg:px-8">
        {children}
        <footer className="mt-12 border-t border-neutral-200 pt-6 text-center text-xs text-neutral-400 dark:border-neutral-800 dark:text-neutral-500">
          {t('Summaries and analysis are generated from the transcript. Review the transcript before acting on any decision or task.')}
        </footer>
      </main>

      {accountOpen && <AccountModal user={user} onClose={() => setAccountOpen(false)} onSaved={(m) => onNotify?.(m)} />}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} items={visibleNav} />
    </div>
  );
}
