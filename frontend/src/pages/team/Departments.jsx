import { useState } from 'react';
import { api } from '../../api/index.js';
import { orElse, useLoad } from '../../app/hooks.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useAction } from '../../app/toast.jsx';
import {
  Avatar,
  Button,
  Card,
  ColourPicker,
  Confirm,
  cx,
  Dialog,
  H2,
  IconButton,
  Input,
  Load,
  Menu,
  Panel,
  StateCard,
} from '../../ui/index.jsx';

export default function Departments() {
  const { t } = usePrefs();
  const [run] = useAction();
  const [open, setOpen] = useState(null);
  const load = useLoad(readTeams);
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
        isEmpty={(d) => !d.departments.length}
        empty={<StateCard icon="team" title={t('noDepartmentsYet')} text={t('departmentsText')} />}
      >
        {(d) => (
          <>
            <div className="grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(290px,1fr))]">
              {d.departments.map((x) => (
                <Nest
                  key={x.id}
                  department={x}
                  menu={[
                    { label: t('edit'), icon: 'edit', onClick: () => setOpen({ edit: x }) },
                    { label: t('delete'), icon: 'bin', danger: true, onClick: () => setOpen({ remove: x }) },
                  ]}
                />
              ))}
            </div>
            {d.alone.length > 0 && (
              <Panel
                icon="team"
                tone="amber"
                title={t('noTeamTitle')}
                text={t('noTeamText')}
                side={<Button to="/team/people">{t('people')}</Button>}
              >
                <ul className="flex flex-wrap gap-3">
                  {d.alone.map((p) => (
                    <li key={p.id} className="flex items-center gap-2 rounded-full border border-line py-1 ps-1 pe-4">
                      <Avatar name={p.name} size={30} />
                      <bdi>{p.name}</bdi>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </>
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

async function readTeams() {
  const [departments, members] = await Promise.all([api.departments(), orElse(api.members(), [])]);
  return {
    departments: departments.map((d) => ({
      ...d,
      list: members
        .filter((m) => m.departments.some((x) => x.id === d.id))
        .map((m) => ({ id: m.id, name: m.name, head: m.departments.find((x) => x.id === d.id).is_head })),
    })),
    alone: members.filter((m) => !m.departments.length),
  };
}

// A department as a nest: its colour in the middle and its people around it.
function Nest({ department: d, menu }) {
  const { t, count, number } = usePrefs();
  const ring = d.list.slice(0, 8);
  const head = d.list.find((p) => p.head);
  return (
    <Card as="article" className="nest flex flex-col gap-3 p-4!" style={{ '--tint': d.color || undefined }}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <H2 className="truncate">
            <bdi>{d.name}</bdi>
          </H2>
          <p className="text-sm text-muted">{head ? t('headIs', { name: head.name }) : t('noHead')}</p>
        </div>
        <Menu
          items={menu}
          trigger={(p) => <IconButton icon="dots" label={t('moreFor', { name: d.name })} className="-me-2 -mt-1" {...p} />}
        />
      </div>
      <div className="soft relative mx-auto flex size-52 items-center justify-center rounded-full">
        <span aria-hidden="true" className="absolute inset-7 rounded-full border border-dashed border-line-strong/60" />
        <span className="tint flex size-20 flex-col items-center justify-center rounded-full text-white shadow-overlay">
          <b className="font-display text-2xl/7">{number(d.list.length || d.members || 0)}</b>
          <span className="text-xs/4">{t('peopleWord')}</span>
        </span>
        <ul className="orbit absolute inset-0">
          {ring.map((p, i) => {
            const a = (i / ring.length) * 2 * Math.PI - Math.PI / 2;
            return (
              <li
                key={p.id}
                title={p.name}
                className="absolute -m-5 size-10"
                style={{ left: `${50 + 36.5 * Math.cos(a)}%`, top: `${50 + 36.5 * Math.sin(a)}%` }}
              >
                <span className={cx('block rounded-full ring-3', p.head ? 'ring-amber' : 'ring-card')}>
                  <Avatar name={p.name} size={40} />
                </span>
                <span className="sr-only">{p.name}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="text-center text-sm text-muted">
        {d.list.length > ring.length ? t('andMore', { n: number(d.list.length - ring.length) }) : count('person', d.list.length)}
      </p>
    </Card>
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
