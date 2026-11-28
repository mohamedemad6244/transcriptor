import React from 'react';
import { ArrowRight, AudioLines, KanbanSquare, LogOut, Settings, Users } from 'lucide-react';
import { User } from '../../types';

export type View = 'meetings' | 'tasks' | 'settings' | 'users';

interface NavbarProps {
  user: User;
  view: View;
  onNavigate: (view: View) => void;
  onBack?: () => void;
  onLogout: () => void;
}

const roleLabel: Record<string, string> = { admin: 'أدمن', manager: 'مدير مشروع', member: 'عضو' };

export default function Navbar({ user, view, onNavigate, onBack, onLogout }: NavbarProps) {
  const link = (key: View, label: React.ReactNode) => (
    <button
      key={key}
      onClick={() => onNavigate(key)}
      className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm ${view === key ? 'bg-indigo-50 font-semibold text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`}
    >
      {label}
    </button>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4">
        {onBack && (
          <button onClick={onBack} className="flex items-center gap-1 rounded-lg px-2 py-1 text-sm text-slate-600 hover:bg-slate-100">
            <ArrowRight className="h-4 w-4" /> الاجتماعات
          </button>
        )}
        <button onClick={() => onNavigate('meetings')} className="flex items-center gap-2 font-bold text-indigo-700">
          <AudioLines className="h-5 w-5" /> تفريغ الاجتماعات
        </button>

        <nav className="ms-2 flex items-center gap-1">
          {link('meetings', 'الاجتماعات')}
          {link('tasks', <><KanbanSquare className="h-4 w-4" /> Tasks</>)}
          {user.role === 'admin' && link('users', <><Users className="h-4 w-4" /> المستخدمين</>)}
          {user.role === 'admin' && link('settings', <><Settings className="h-4 w-4" /> الإعدادات</>)}
        </nav>

        <div className="ms-auto flex items-center gap-2">
          <span className="hidden text-xs text-slate-500 sm:inline">
            {user.display_name} · {roleLabel[user.role] || user.role}
          </span>
          <button onClick={onLogout} title="خروج" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-red-600">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
