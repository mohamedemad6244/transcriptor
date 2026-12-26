import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PrefsProvider } from './prefs.jsx';
import { SessionProvider, SignedIn } from './session.jsx';
import { ToastProvider } from './toast.jsx';
import Shell from './Shell.jsx';
import { Loading, Problem } from '../ui/index.jsx';

const Welcome = lazy(() => import('../pages/Welcome.jsx'));
const SignIn = lazy(() => import('../pages/SignIn.jsx'));
const ForgotPassword = lazy(() => import('../pages/ForgotPassword.jsx'));
const NewPassword = lazy(() => import('../pages/NewPassword.jsx'));
const Contact = lazy(() => import('../pages/Contact.jsx'));
const SharedMeeting = lazy(() => import('../pages/SharedMeeting.jsx'));
const Today = lazy(() => import('../pages/Today.jsx'));
const Meetings = lazy(() => import('../pages/Meetings.jsx'));
const NewMeeting = lazy(() => import('../pages/NewMeeting.jsx'));
const Meeting = lazy(() => import('../pages/meeting/Meeting.jsx'));
const SendTasks = lazy(() => import('../pages/SendTasks.jsx'));
const Tasks = lazy(() => import('../pages/Tasks.jsx'));
const Projects = lazy(() => import('../pages/Projects.jsx'));
const Project = lazy(() => import('../pages/Project.jsx'));
const Ask = lazy(() => import('../pages/Ask.jsx'));
const Week = lazy(() => import('../pages/Week.jsx'));
const Team = lazy(() => import('../pages/team/Team.jsx'));
const Settings = lazy(() => import('../pages/settings/Settings.jsx'));
const Calendar = lazy(() => import('../pages/Calendar.jsx'));
const PrintMeeting = lazy(() => import('../pages/PrintMeeting.jsx'));
const ConnectApp = lazy(() => import('../pages/ConnectApp.jsx'));

const Wait = () => (
  <div className="mx-auto w-full max-w-[960px] p-6 lg:p-10">
    <Loading />
  </div>
);
const Missing = () => (
  <div className="p-4 pt-[16vh]">
    <Problem error={{ status: 404 }} />
  </div>
);

export default function App() {
  return (
    <PrefsProvider>
      <ToastProvider>
        <BrowserRouter>
          <SessionProvider>
            <Suspense fallback={<Wait />}>
              <Routes>
                <Route path="/" element={<Welcome />} />
                <Route path="/signup" element={<Welcome start="account" />} />
                <Route path="/login" element={<SignIn />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/share/:token" element={<SharedMeeting />} />
                <Route element={<SignedIn />}>
                  <Route path="/new-password" element={<NewPassword />} />
                  <Route path="/meetings/:id/print" element={<PrintMeeting />} />
                  <Route element={<Shell />}>
                    <Route path="/today" element={<Today />} />
                    <Route path="/meetings" element={<Meetings />} />
                    <Route path="/meetings/new" element={<NewMeeting />} />
                    <Route path="/meetings/:id" element={<Meeting />} />
                    <Route path="/send" element={<SendTasks />} />
                    <Route path="/tasks" element={<Tasks />} />
                    <Route path="/projects" element={<Projects />} />
                    <Route path="/projects/:id" element={<Project />} />
                    <Route path="/ask" element={<Ask />} />
                    <Route path="/search" element={<Ask search />} />
                    <Route path="/week" element={<Week />} />
                    <Route path="/team" element={<Navigate to="/team/people" replace />} />
                    <Route path="/team/:tab" element={<Team />} />
                    <Route path="/settings" element={<Navigate to="/settings/account" replace />} />
                    <Route path="/settings/:tab" element={<Settings />} />
                    <Route path="/connect/:provider?" element={<ConnectApp />} />
                    <Route path="/calendar" element={<Calendar />} />
                    <Route path="*" element={<Missing />} />
                  </Route>
                </Route>
              </Routes>
            </Suspense>
          </SessionProvider>
        </BrowserRouter>
      </ToastProvider>
    </PrefsProvider>
  );
}
