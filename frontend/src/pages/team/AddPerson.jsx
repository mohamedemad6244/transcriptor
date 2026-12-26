import { useState } from 'react';
import { api } from '../../api/index.js';
import { orElse, useLoad } from '../../app/hooks.js';
import { usePrefs } from '../../app/prefs.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, Dialog, Input, Segmented, Select } from '../../ui/index.jsx';
import SignInDetails from './SignInDetails.jsx';
import { useSession } from '../../app/session.jsx';

export default function AddPerson({ roles, departments, onClose }) {
  const { t } = usePrefs();
  const [run, busy] = useAction();
  const { can } = useSession();
  const odoo = useLoad(() => (can('sendToOdoo') ? orElse(api.odooUsers(), []) : []));
  const [how, setHow] = useState('new');
  const first = String((roles.find((r) => !r.is_manager) ?? roles[0])?.id ?? '');
  const [f, setF] = useState({ name: '', username: '', workspace: '', role: first, department: '', odoo: '' });
  const [bad, setBad] = useState('');
  const [made, setMade] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    const username = f.username.trim();
    if (username.length < 3 || username.length > 50) return setBad(t('usernameLength'));
    setBad('');
    if (how === 'old') {
      const ok = await run(
        () =>
          api.addMember({ username, workspace: f.workspace.trim(), role_id: +f.role, department_id: f.department ? +f.department : null }),
        t('personAdded'),
      );
      return ok && onClose();
    }
    const linked = (odoo.data ?? []).find((x) => String(x.id) === f.odoo);
    let user;
    const ok = await run(async () => {
      user = await api.addUser({
        username,
        display_name: f.name.trim(),
        odoo_user_id: linked?.id ?? null,
        odoo_user_name: linked?.name ?? '',
      });
    });
    if (!ok) return;
    // The account exists now, so its password must be shown even if the role could not be saved.
    setMade(user);
    if (f.role || f.department)
      await run(() =>
        api.updateMember(user.id, { ...(f.role && { role_id: +f.role }), ...(f.department && { departments: [{ id: +f.department }] }) }),
      );
  };
  if (made) return <SignInDetails user={made} onClose={onClose} />;
  return (
    <Dialog
      title={t('addPerson')}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" kind="main" busy={!!busy} disabled={!f.username.trim() || (how === 'old' && !f.role)}>
            {t('add')}
          </Button>
        </>
      }
    >
      <Segmented
        label={t('addPerson')}
        value={how}
        onChange={setHow}
        items={[
          ['new', t('newAccount')],
          ['old', t('existingAccount')],
        ]}
      />
      <p className="text-sm text-muted">{t(how === 'new' ? 'newAccountText' : 'existingAccountText')}</p>
      {how === 'new' && <Input label={t('fullName')} value={f.name} onChange={set('name')} dir="auto" />}
      <Input
        label={t('username')}
        value={f.username}
        onChange={set('username')}
        dir="ltr"
        autoCapitalize="none"
        autoComplete="off"
        error={bad}
      />
      {how === 'old' && <Input label={t('fromWorkspace')} optional value={f.workspace} onChange={set('workspace')} dir="auto" />}
      <Select label={t('role')} value={f.role} onChange={set('role')} options={roles.map((r) => [String(r.id), r.name])} />
      <Select
        label={t('department')}
        optional
        value={f.department}
        onChange={set('department')}
        options={[['', t('noDepartment')], ...departments.map((d) => [String(d.id), d.name])]}
      />
      {how === 'new' && odoo.data?.length > 0 && (
        <Select
          label={t('odooUser')}
          optional
          help={t('odooUserHelp')}
          value={f.odoo}
          onChange={set('odoo')}
          options={[['', t('notLinked')], ...odoo.data.map((x) => [String(x.id), x.name])]}
        />
      )}
    </Dialog>
  );
}
