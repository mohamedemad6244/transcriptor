import { useState } from 'react';
import { api } from '../api/index.js';
import { orElse, useLoad } from '../app/hooks.js';
import { usePrefs } from '../app/prefs.jsx';
import { useAction } from '../app/toast.jsx';
import { Button, Checkbox, ColourPicker, Dialog, Input, Select } from '../ui/index.jsx';
import { useSession } from '../app/session.jsx';

export default function ProjectDialog({ project, onClose, onSaved }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const { can } = useSession();
  const odoo = useLoad(() => (can('sendToOdoo') ? orElse(api.odooProjects(), []) : []));
  const departments = useLoad(() => orElse(api.departments(), []));
  const [f, setF] = useState({
    name: project?.name ?? '',
    client: project?.client ?? '',
    color: project?.color || '#0b4f4e',
    odoo: project?.odoo_project_id ? String(project.odoo_project_id) : '',
    departments: project?.departments ?? [],
  });
  const save = async () => {
    if (!f.name.trim()) return;
    const linked = (odoo.data ?? []).find((x) => String(x.id) === f.odoo);
    const body = {
      name: f.name.trim(),
      client: f.client.trim(),
      color: f.color,
      odoo_project_id: f.odoo ? +f.odoo : null,
      odoo_project_name: linked?.name ?? (f.odoo ? project?.odoo_project_name : '') ?? '',
      departments: f.departments,
    };
    let saved;
    if (await run(async () => (saved = await (project ? api.updateProject(project.id, body) : api.addProject(body))), t('saved')))
      onSaved(saved);
  };
  const missing = f.odoo && !(odoo.data ?? []).some((x) => String(x.id) === f.odoo);
  return (
    <Dialog
      title={t(project ? 'editProject' : 'newProject')}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" kind="main" busy={!!busy} disabled={!f.name.trim()}>
            {t('save')}
          </Button>
        </>
      }
    >
      <Input label={t('projectName')} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} dir="auto" autoFocus />
      <Input label={t('client')} optional value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })} dir="auto" />
      <Select
        label={t('odooProject')}
        optional
        value={f.odoo}
        onChange={(e) => setF({ ...f, odoo: e.target.value })}
        options={[
          ['', t('notLinked')],
          ...(missing ? [[f.odoo, project?.odoo_project_name || f.odoo]] : []),
          ...(odoo.data ?? []).map((x) => [String(x.id), x.name]),
        ]}
      />
      <ColourPicker value={f.color} onChange={(color) => setF({ ...f, color })} />
      {departments.data?.length > 0 && (
        <DepartmentChoice all={departments.data} value={f.departments} onChange={(x) => setF({ ...f, departments: x })} />
      )}
    </Dialog>
  );
}

export function DepartmentChoice({ all, value, onChange }) {
  const { t } = usePrefs();
  return (
    <fieldset>
      <legend className="text-sm/[22px] font-semibold">{t('departments')}</legend>
      <div className="flex flex-wrap gap-x-6">
        {all.map((d) => (
          <Checkbox
            key={d.id}
            label={<bdi>{d.name}</bdi>}
            checked={value.includes(d.id)}
            onChange={(e) => onChange(e.target.checked ? [...value, d.id] : value.filter((x) => x !== d.id))}
          />
        ))}
      </div>
    </fieldset>
  );
}
