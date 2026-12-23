import { useState } from 'react';
import { api } from '../../api/index.js';
import { useLoad } from '../../app/hooks.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, Card, ColourPicker, Confirm, Dialog, Dot, H2, IconButton, Input, Load, Menu, StateCard } from '../../ui/index.jsx';

export default function Departments() {
  const { t, count } = usePrefs();
  const [run] = useAction();
  const [open, setOpen] = useState(null);
  const load = useLoad(api.departments);
  const add = (
    <Button kind="main" icon="plus" onClick={() => setOpen({ edit: {} })}>
      {t('newDepartment')}
    </Button>
  );
  const done = () => {
    setOpen(null);
    load.reload(true);
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-muted">{t('departmentsText')}</p>
        {add}
      </div>
      <Load
        load={load}
        isEmpty={(x) => !x.length}
        empty={<StateCard icon="team" title={t('noDepartmentsYet')} text={t('departmentsText')} />}
      >
        {(x) => (
          <div className="grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(260px,1fr))]">
            {x.map((d) => (
              <Card as="article" key={d.id} className="flex items-center gap-3 p-4!">
                <Dot color={d.color} />
                <div className="min-w-0 flex-1">
                  <H2>
                    <bdi>{d.name}</bdi>
                  </H2>
                  {d.members !== undefined && <p className="text-sm text-muted">{count('person', d.members)}</p>}
                </div>
                <Menu
                  items={[
                    { label: t('edit'), icon: 'edit', onClick: () => setOpen({ edit: d }) },
                    { label: t('delete'), icon: 'bin', danger: true, onClick: () => setOpen({ remove: d }) },
                  ]}
                  trigger={(p) => <IconButton icon="dots" label={t('moreFor', { name: d.name })} {...p} />}
                />
              </Card>
            ))}
          </div>
        )}
      </Load>
      {open?.edit && <DepartmentDialog department={open.edit} onClose={() => setOpen(null)} onSaved={done} />}
      {open?.remove && (
        <Confirm
          danger
          title={t('deleteDepartmentAsk')}
          text={t('deleteDepartmentText', { name: open.remove.name })}
          action={t('delete')}
          onClose={() => setOpen(null)}
          onYes={async () => (await run(() => api.deleteDepartment(open.remove.id), t('deleted'))) && done()}
        />
      )}
    </>
  );
}

function DepartmentDialog({ department: d, onClose, onSaved }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const [name, setName] = useState(d.name ?? '');
  const [color, setColor] = useState(d.color || '#0b4f4e');
  return (
    <Dialog
      title={t(d.id ? 'editDepartment' : 'newDepartment')}
      onClose={onClose}
      onSubmit={async () =>
        name.trim() &&
        (await run(
          () => (d.id ? api.updateDepartment(d.id, { name: name.trim(), color }) : api.addDepartment({ name: name.trim(), color })),
          t('saved'),
        )) &&
        onSaved()
      }
      footer={
        <>
          <Button onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" kind="main" busy={!!busy} disabled={!name.trim()}>
            {t('save')}
          </Button>
        </>
      }
    >
      <Input label={t('name')} value={name} onChange={(e) => setName(e.target.value)} dir="auto" autoFocus />
      <ColourPicker value={color} onChange={setColor} />
    </Dialog>
  );
}
