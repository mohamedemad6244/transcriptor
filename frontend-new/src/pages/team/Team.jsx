import { useNavigate, useParams } from 'react-router-dom';
import { usePrefs } from '../../app/prefs.jsx';
import { useSession } from '../../app/session.jsx';
import { Page, Problem, Tabs } from '../../ui/index.jsx';
import Departments from './Departments.jsx';
import People from './People.jsx';
import Roles from './Roles.jsx';

const PARTS = { people: People, departments: Departments, roles: Roles };

export default function Team() {
  const { t } = usePrefs();
  const { can } = useSession();
  const go = useNavigate();
  const { tab } = useParams();
  const mine = Object.keys(PARTS).filter(can);
  const now = mine.includes(tab) ? tab : mine[0];
  const Part = PARTS[now];
  return (
    <Page title={t('navTeam')}>
      {Part ? (
        <>
          <Tabs label={t('navTeam')} value={now} onChange={(x) => go(`/team/${x}`, { replace: true })} items={mine.map((x) => [x, t(x)])} />
          <Part />
        </>
      ) : (
        <Problem error={{ status: 403 }} />
      )}
    </Page>
  );
}
