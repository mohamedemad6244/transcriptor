import React, { useId } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useI18n } from '../../i18n';

interface Props {
  projects: { id: number; name: string }[];
  meetings: ReadonlyMap<string, string>;
  project: string;
  meeting: string;
  allProjects?: string;
}

export default function ProjectMeetingFilters({ projects, meetings, project, meeting, allProjects = '' }: Props) {
  const { t } = useI18n();
  const filterId = useId();
  const [params, setParams] = useSearchParams();
  function changeFilter(key: 'project' | 'meeting', value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === 'project') next.delete('meeting');
    setParams(next);
  }

  return <div className="grid max-w-3xl gap-3 sm:grid-cols-2">
      <div className="min-w-0"><label className="label" htmlFor={filterId + '-project'}>{t('Project')}</label>
        <select id={filterId + '-project'} value={project} className="input" onChange={e => changeFilter('project', e.target.value)}>
          <option value={allProjects}>{t('All projects')}</option>
          {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      <div className="min-w-0"><label className="label" htmlFor={filterId + '-meeting'}>{t('Meeting')}</label>
        <select id={filterId + '-meeting'} value={meeting} className="input" disabled={!meetings.size} onChange={e => changeFilter('meeting', e.target.value)}>
          <option value="">{t('All meetings')}</option>
          {Array.from(meetings, ([id, title]) => <option key={id} value={id} dir="auto">{title}</option>)}
        </select>
      </div>
    </div>;
}
