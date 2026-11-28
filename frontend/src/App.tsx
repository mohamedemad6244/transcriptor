import React, { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import AppShell, { View } from './components/layout/AppShell';
import MeetingsPage from './pages/Meetings/MeetingsPage';
import MeetingPage from './pages/Meeting/MeetingPage';
import TasksPage from './pages/Tasks/TasksPage';
import SettingsPage from './pages/Settings/SettingsPage';
import UsersPage from './pages/Users/UsersPage';
import LoginPage from './pages/Login/LoginPage';
import ToastContainer, { ToastMessage } from './components/ui/Toast';
import { authStore, apiService } from './services/api';
import { User } from './types';

// Create TanStack Query Client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5000,
      retry: 1,
    },
  },
});

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [view, setView] = useState<View>('meetings');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    if (!authStore.token) {
      setBooting(false);
      return;
    }
    apiService.me()
      .then(setUser)
      .catch(() => authStore.clear())
      .finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    const onLogout = () => setUser(null);
    window.addEventListener('tr:logout', onLogout);
    return () => window.removeEventListener('tr:logout', onLogout);
  }, []);

  const addToast = (type: 'success' | 'error' | 'info', title: string, description?: string) => {
    const id = `toast-${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, type, title, description }]);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-neutral-50 text-sm text-neutral-400 dark:bg-neutral-950">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginPage onLogin={(session) => setUser(session.user)} />
        <ToastContainer toasts={toasts} removeToast={removeToast} />
      </>
    );
  }

  const navigate = (next: View) => {
    setSelectedId(null);
    setView(next);
  };

  return (
    <QueryClientProvider client={queryClient}>
      <AppShell
        user={user}
        view={view}
        onNavigate={navigate}
        onBack={selectedId ? () => setSelectedId(null) : undefined}
        onLogout={() => { authStore.clear(); setUser(null); }}
      >
        {selectedId ? (
          <MeetingPage meetingId={selectedId} addToast={addToast} />
        ) : view === 'meetings' ? (
          <MeetingsPage onOpen={setSelectedId} addToast={addToast} />
        ) : view === 'tasks' ? (
          <TasksPage user={user} addToast={addToast} />
        ) : view === 'users' && user.role === 'admin' ? (
          <UsersPage me={user} addToast={addToast} />
        ) : view === 'settings' && user.role === 'admin' ? (
          <SettingsPage addToast={addToast} />
        ) : (
          <MeetingsPage onOpen={setSelectedId} addToast={addToast} />
        )}
      </AppShell>
      <ToastContainer toasts={toasts} removeToast={removeToast} />
    </QueryClientProvider>
  );
}
