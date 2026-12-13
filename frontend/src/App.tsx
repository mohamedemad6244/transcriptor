import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import AppShell from './components/layout/AppShell';
import ProjectAskPage from './pages/Overview/ProjectAskPage';
import ProjectReviewPage from './pages/Overview/ProjectReviewPage';
import DigestPage from './pages/Overview/DigestPage';
import OverviewPage from './pages/Overview/OverviewPage';
import MeetingsPage from './pages/Meetings/MeetingsPage';
const CalendarPage = React.lazy(() => import('./pages/Calendar/CalendarPage'));
import MeetingPage from './pages/Meeting/MeetingPage';
import ProjectsPage from './pages/Projects/ProjectsPage';
import SearchPage from './pages/Search/SearchPage';
import SharePage from './pages/Share/SharePage';
import PrintPage from './pages/Meeting/PrintPage';
import TasksPage from './pages/Tasks/TasksPage';
import SettingsPage from './pages/Settings/SettingsPage';
import TeamPage from './pages/Team/TeamPage';
import { AccessProvider, useAccess } from './services/access';
import LoginPage from './pages/Login/LoginPage';
import ChangePasswordPage from './pages/Login/ChangePasswordPage';
import ToastContainer, { ToastMessage } from './components/ui/Toast';
import { authStore, apiService } from './services/api';
import { I18nProvider, useI18n } from './i18n';
import { User } from './types';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5000,
      retry: 1,
    },
  },
});

export type AddToast = (type: 'success' | 'error' | 'info', title: string, description?: string) => void;

function MeetingRoute({ addToast, canShare, canAssign }: { addToast: AddToast; canShare: boolean; canAssign: boolean }) {
  const { id = '' } = useParams();
  return <MeetingPage key={id} meetingId={id} addToast={addToast} canShare={canShare} canAssign={canAssign} />;
}

function AuthedApp(props: { user: User; onLogout: () => void; addToast: AddToast }) {
  return <AccessProvider><AuthedRoutes {...props} /></AccessProvider>;
}

function AuthedRoutes({ user, onLogout, addToast }: { user: User; onLogout: () => void; addToast: AddToast }) {
  const navigate = useNavigate();
  const openMeeting = (id: string) => navigate(`/meetings/${id}`);
  const { can, me, loading } = useAccess();
  const { t } = useI18n();
  const isAdmin = can('workspace.settings');
  const [motion, setMotion] = useState(() => {
    try { return localStorage.getItem('ms-motion') !== 'off'; } catch { return true; }
  });
  useEffect(() => {
    document.documentElement.dataset.motion = motion ? 'on' : 'off';
    try { localStorage.setItem('ms-motion', motion ? 'on' : 'off'); } catch { /* Optional preference. */ }
  }, [motion]);

  if (!loading && me && !me.workspace) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="card max-w-md p-6 text-center">
          <h1 className="text-lg font-bold">{t('You are not in any workspace')}</h1>
          <p className="mt-2 text-sm text-[var(--workspace-muted)]">{t('Ask an Admin to add you to a workspace, then sign in again.')}</p>
          <button className="btn-secondary mt-4" onClick={onLogout}>{t('Sign out')}</button>
        </div>
      </div>
    );
  }

  return (
    <AppShell motion={motion} user={user} onLogout={onLogout} onNotify={(m) => addToast('success', m)}>
      <Routes>
        <Route path="/" element={<OverviewPage user={user} onOpen={openMeeting} addToast={addToast} />} />
        <Route path="/gaps" element={<ProjectReviewPage />} />
        <Route path="/ask" element={<ProjectAskPage />} />
        <Route path="/digest" element={<DigestPage />} />
        <Route path="/analytics" element={<OverviewPage user={user} onOpen={openMeeting} addToast={addToast} />} />
        <Route path="/meetings" element={<MeetingsPage onOpen={openMeeting} addToast={addToast} showOwner={me?.role.is_manager || isAdmin} />} />
        <Route path="/calendar" element={<React.Suspense fallback={<Loader2 className="animate-spin" />}>
          {me?.workspace && <CalendarPage key={user.id + ':' + me.workspace.id} userId={user.id} workspaceId={me.workspace.id} addToast={addToast} />}
        </React.Suspense>} />
        <Route path="/meetings/:id" element={<MeetingRoute addToast={addToast} canShare={can('share.manage')} canAssign={can('odoo.send')} />} />
        <Route path="/projects" element={<ProjectsPage onOpen={openMeeting} addToast={addToast} canUseOdoo={can('odoo.send')} />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/tasks" element={<TasksPage user={user} addToast={addToast} />} />
        <Route path="/users" element={loading ? null : can('team.view') ? <TeamPage me={user} addToast={addToast} /> : <Navigate to="/" replace />} />
        <Route path="/settings" element={<SettingsPage addToast={addToast} isAdmin={isAdmin} motion={motion} onMotionChange={setMotion} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

function Root() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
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
    const onLogout = () => { queryClient.clear(); setUser(null); };
    window.addEventListener('tr:logout', onLogout);
    return () => window.removeEventListener('tr:logout', onLogout);
  }, []);

  const addToast: AddToast = (type, title, description) => {
    const id = `toast-${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, type, title, description }]);
  };
  const removeToast = (id: string) => setToasts((prev) => prev.filter((t) => t.id !== id));

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-neutral-400">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  return (
    <>
      <Routes>
        {/* Public, read-only shared meeting: works without signing in. */}
        <Route path="/share/:token" element={<SharePage />} />
        {/* Print view has no sidebar; it needs a signed-in user like the meeting itself. */}
        <Route path="/print/:id" element={user ? <PrintPage /> : <LoginPage onLogin={(session) => setUser(session.user)} />} />
        <Route
          path="*"
          element={
            user && user.must_change_password ? (
              <ChangePasswordPage user={user} onChanged={setUser} onLogout={() => { authStore.clear(); queryClient.clear(); setUser(null); }} />
            ) : user ? (
              <AuthedApp user={user} addToast={addToast} onLogout={() => { authStore.clear(); queryClient.clear(); setUser(null); }} />
            ) : (
              <LoginPage onLogin={(session) => setUser(session.user)} />
            )
          }
        />
      </Routes>
      <ToastContainer toasts={toasts} removeToast={removeToast} />
    </>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Root />
        </BrowserRouter>
      </QueryClientProvider>
    </I18nProvider>
  );
}
