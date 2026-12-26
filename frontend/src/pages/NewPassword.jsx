import { useNavigate } from 'react-router-dom';
import { usePrefs } from '../app/prefs.jsx';
import { useSession } from '../app/session.jsx';
import { H1 } from '../ui/index.jsx';
import PasswordForm from './PasswordForm.jsx';
import PublicFrame from './PublicFrame.jsx';

// First sign in with a temporary password.
export default function NewPassword() {
  const { t } = usePrefs();
  const { reload } = useSession();
  const go = useNavigate();
  return (
    <PublicFrame>
      <div>
        <H1>{t('choosePassword')}</H1>
        <p className="text-muted">{t('choosePasswordText')}</p>
      </div>
      <PasswordForm
        temporary
        action={t('saveAndContinue')}
        onDone={async () => {
          await reload();
          go('/today', { replace: true });
        }}
      />
    </PublicFrame>
  );
}
