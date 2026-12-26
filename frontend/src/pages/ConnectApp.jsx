import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api/index.js';
import { usePrefs } from '../app/prefs.jsx';
import { useToast } from '../app/toast.jsx';
import { Button, Loading, Page, StateCard } from '../ui/index.jsx';

// Google, Microsoft and the others send the person back here after they agree.
// The backend returns them to /platform-callback.html, a small file in public/ that opens this page.
// /connect/<provider> works too, if you ever change the return address.
export default function ConnectApp() {
  const { provider: named } = useParams();
  const [params] = useSearchParams();
  const { t } = usePrefs();
  const go = useNavigate();
  const toast = useToast();
  const [error, setError] = useState(null);
  const once = useRef(false); // a code works one time only
  const provider = named ?? params.get('provider') ?? sessionStorage.getItem('dawwin-connecting');
  const code = params.get('code');
  const state = params.get('state');
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    if (!provider || !code || !state) return setError(new Error(t('connectRefused')));
    api.confirmConnect(provider, code, state).then(() => {
      sessionStorage.removeItem('dawwin-connecting');
      toast.done(t('appConnected'));
      go('/settings/apps', { replace: true });
    }, setError);
  }, [provider, code, state, t, go, toast]);
  return (
    <Page narrow title={t('connectApp')}>
      {error ? (
        <StateCard
          tone="danger"
          title={t('connectFailed')}
          detail={error.message}
          actions={
            <Button kind="main" to="/settings/apps">
              {t('back')}
            </Button>
          }
        />
      ) : (
        <Loading rows={1} />
      )}
    </Page>
  );
}
