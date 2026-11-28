import React, { useEffect, useState } from 'react';
import { ArrowLeft, AudioLines, KanbanSquare, LogOut, Moon, Settings, Sun, Users } from 'lucide-react';
import { User } from '../../types';

export type View = 'meetings' | 'tasks' | 'settings' | 'users';

interface AppShellProps {
  user: User;
  view: View;
  onNavigate: (view: View) => void;
  onBack?: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const roleLabel: Record<string, string> = { admin: 'Admin', manager: 'Manager', member: 'Member' };

function useTheme() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('tr-theme');
    if (saved) return saved === 'dark';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('tr-theme', dark ? 'dark' : 'light');
  }, [dark]);
  return { dark, toggle: () => setDark((d) => !d) };
}

export default function AppShell({ user, view, onNavigate, onBack, onLogout, children }: AppShellProps) {
  const { dark, toggle } = useTheme();

  const navItems: { key: View; label: string; icon: React.ReactNode; adminOnly?: boolean }[] = [
    { key: 'meetings', label: 'Meetings', icon: <AudioLines className="h-4 w-4" /> },
    { key: 'tasks', label: 'Tasks', icon: <KanbanSquare className="h-4 w-4" /> },
    { key: 'users', label: 'Users', icon: <Users className="h-4 w-4" />, adminOnly: true },
    { key: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" />, adminOnly: true },
  ];

  const visibleNav = navItems.filter((item) => !item.adminOnly || user.role === 'admin');

  const navButton = (item: (typeof navItems)[number]) => (
    <button
      key={item.key}
      onClick={() => onNavigate(item.key)}
      className={`nav-item ${view === item.key ? 'nav-item-active' : ''}`}
    >
      {item.icon}
      {item.label}
    </button>
  );

  return (
    <div className="min-h-screen lg:pl-60">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900 lg:flex">
        <button
          onClick={() => onNavigate('meetings')}
          className="flex h-14 items-center gap-2.5 border-b border-neutral-200 px-4 font-semibold text-neutral-900 dark:border-neutral-800 dark:text-neutral-100"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <AudioLines className="h-4 w-4" />
          </span>
          Transcriptor
        </button>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {onBack && (
            <button onClick={onBack} className="nav-item mb-2 w-full">
              <ArrowLeft className="h-4 w-4" /> All meetings
            </button>
          )}
          {visibleNav.map(navButton)}
        </nav>

        <div className="border-t border-neutral-200 p-3 dark:border-neutral-800">
          <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
              {(user.display_name || user.username).slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">{user.display_name}</p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">{roleLabel[user.role] || user.role}</p>
            </div>
            <button onClick={toggle} title={dark ? 'Switch to light mode' : 'Switch to dark mode'} className="icon-btn">
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button onClick={onLogout} title="Sign out" className="icon-btn hover:text-red-600 dark:hover:text-red-400">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 border-b border-neutral-200 bg-white/90 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/90 lg:hidden">
        <div className="flex h-14 items-center gap-1 px-3">
          {onBack ? (
            <button onClick={onBack} className="icon-btn mr-1">
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : (
            <span className="mr-1 flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <AudioLines className="h-4 w-4" />
            </span>
          )}
          <nav className="flex flex-1 items-center gap-1 overflow-x-auto">{visibleNav.map(navButton)}</nav>
          <button onClick={toggle} title={dark ? 'Switch to light mode' : 'Switch to dark mode'} className="icon-btn">
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button onClick={onLogout} title="Sign out" className="icon-btn hover:text-red-600 dark:hover:text-red-400">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
        {children}
        <footer className="mt-12 border-t border-neutral-200 pt-6 text-center text-xs text-neutral-400 dark:border-neutral-800 dark:text-neutral-500">
          Summaries and analysis are generated from the transcript. Review the transcript before acting on any
          decision or task.
        </footer>
      </main>
    </div>
  );
}
