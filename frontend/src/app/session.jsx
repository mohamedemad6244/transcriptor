import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { api } from '../api/index.js';
import { hasSession, setSession, whenSignedOut } from '../api/client.js';
import { canDo, mayOnMeeting } from './can.js';
import { access as readAccess } from '../api/shapes.js';
import { Loading, Problem } from '../ui/index.jsx';

const Session = createContext(null);
export const useSession = () => useContext(Session);

export function SessionProvider({ children }) {
  const [state, setState] = useState({ status: hasSession() ? 'loading' : 'out' });
  const load = useCallback(async () => {
    try {
      const user = await api.me();
      // Someone who has to choose a password first may not be allowed to read the rest yet.
      const access = await api.access().catch(() => readAccess({}));
      setState({ status: 'in', user, access });
    } catch (error) {
      setState(error.status === 401 ? { status: 'out' } : { status: 'problem', error });
    }
  }, []);
  useEffect(() => {
    whenSignedOut(() => setState({ status: 'out', expired: true }));
    if (hasSession()) load();
  }, [load]);
  const value = useMemo(
    () => ({
      ...state,
      can: (what) => canDo(state.user, state.access, what),
      mayOn: (action, meeting) => mayOnMeeting(state.user, state.access, action, meeting),
      reload: load,
      setUser: (user) => setState((s) => ({ ...s, user })),
      signIn: async (body) => {
        const { token } = await api.signIn(body);
        setSession(token);
        await load();
      },
      signOut: () => {
        setSession(null);
        setState({ status: 'out', left: true });
      },
      switchTo: async (workspace) => {
        const r = await api.switchWorkspace(workspace);
        if (r?.token) setSession(r.token);
        // A full reload, so nothing from the other workspace stays on screen.
        location.assign('/today');
      },
    }),
    [state, load],
  );
  return <Session value={value}>{children}</Session>;
}

export function SignedIn() {
  const { status, user, error, reload, left } = useSession();
  const here = useLocation();
  if (status === 'loading')
    return (
      <div className="mx-auto max-w-[720px] p-10">
        <Loading />
      </div>
    );
  if (status === 'problem')
    return (
      <div className="p-4 pt-[20vh]">
        <Problem error={error} retry={reload} />
      </div>
    );
  // After signing out, the next person starts on Today and not on the last page of someone else.
  if (status === 'out') return <Navigate to="/login" replace state={left ? null : { from: here.pathname + here.search }} />;
  if (user.must_change_password && here.pathname !== '/new-password') return <Navigate to="/new-password" replace />;
  return <Outlet />;
}
