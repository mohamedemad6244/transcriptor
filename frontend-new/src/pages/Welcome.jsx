import { Navigate } from 'react-router-dom';
import { api } from '../api/index.js';
import { DEMO, hasSession } from '../api/client.js';
import { useSession } from '../app/session.jsx';
import { usePrefs } from '../app/prefs.jsx';
import Landing from '../landing/Landing.jsx';

// The landing page and sign up for visitors. Someone already signed in goes to Today.
export default function Welcome({ start }) {
  const { status } = useSession();
  const { t } = usePrefs();
  if (!start && status === 'in' && hasSession()) return <Navigate to="/today" replace />;
  return (
    <Landing
      key={start}
      start={start ?? 'home'}
      links={{ signIn: '/login', newMeeting: '/meetings/new', meetings: '/meetings' }}
      onCreateAccount={async () => {
        // The API has no public sign up yet. Replace this with the real request when it exists (see START-HERE.md).
        if (!DEMO) throw new Error(t('noSignUpYet'));
      }}
      onCreateWorkspace={({ name, withDepartments }) => api.addWorkspace({ name, with_departments: withDepartments })}
    />
  );
}
