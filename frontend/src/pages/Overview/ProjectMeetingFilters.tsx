import React, { useId } from 'react';
import Select from '../../components/ui/Select';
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
        <Select id={filterId + '-project'} className="w-full" value={String(project)}
          options={[{ value: String(allProjects), label: t('All projects') }, ...projects.map(p => ({ value: String(p.id), label: p.name }))]}
          onChange={v => changeFilter('project', v)} />
      </div>
      <div className="min-w-0"><label className="label" htmlFor={filterId + '-meeting'}>{t('Meeting')}</label>
        <Select id={filterId + '-meeting'} className="w-full" value={String(meeting)} disabled={!meetings.size}
          options={[{ value: '', label: t('All meetings') }, ...Array.from(meetings, ([id, title]) => ({ value: String(id), label: String(title) }))]}
          onChange={v => changeFilter('meeting', v)} />
      </div>
    </div>;
}
