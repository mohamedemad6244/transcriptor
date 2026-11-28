import React, { useState } from 'react';
import { Loader2, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react';
import { useCreateUser, useDeleteUser, useUpdateUser, useUsers } from '../../hooks/useApi';
import { Role, User } from '../../types';

interface UsersPageProps {
  me: User;
  addToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

const roleLabel: Record<Role, string> = {
  admin: 'أدمن',
  manager: 'مدير مشروع',
  member: 'عضو',
};

export default function UsersPage({ me, addToast }: UsersPageProps) {
  const users = useUsers(true);
  const createUser = useCreateUser();
  const updateUser = useUpdateUser();
  const deleteUser = useDeleteUser();

  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('member');

  const onCreate = (e: React.FormEvent) => {
    e.preventDefault();
    createUser.mutate({ username: username.trim(), display_name: displayName.trim(), password, role }, {
      onSuccess: () => {
        setUsername(''); setDisplayName(''); setPassword(''); setRole('member');
        addToast('success', 'اتضاف المستخدم');
      },
      onError: (err) => addToast('error', 'مشكلة', (err as Error).message),
    });
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <h1 className="mb-5 flex items-center gap-2 text-xl font-bold"><Users className="h-6 w-6 text-indigo-600" /> المستخدمين</h1>

      <form onSubmit={onCreate} className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-700"><UserPlus className="h-4 w-4" /> مستخدم جديد</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input dir="ltr" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="username"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500" />
          <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="الاسم (اختياري)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500" />
          <input dir="ltr" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="كلمة السر (6 حروف على الأقل)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500" />
          <select value={role} onChange={(e) => setRole(e.target.value as Role)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500">
            <option value="member">عضو</option>
            <option value="manager">مدير مشروع</option>
            <option value="admin">أدمن</option>
          </select>
        </div>
        <button type="submit" disabled={createUser.isPending || username.trim().length < 3 || password.length < 6}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
          {createUser.isPending && <Loader2 className="h-4 w-4 animate-spin" />} أضف
        </button>
      </form>

      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <ul className="divide-y divide-slate-100">
          {(users.data || []).map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{u.display_name} <span dir="ltr" className="text-xs text-slate-400">@{u.username}</span></p>
                <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                  <ShieldCheck className="h-3.5 w-3.5" /> {roleLabel[u.role]}
                  {!u.is_active && <span className="rounded bg-red-100 px-1.5 text-red-700">متوقف</span>}
                </p>
              </div>
              {u.id !== me.id && (
                <div className="flex items-center gap-2">
                  <select
                    value={u.role}
                    onChange={(e) => updateUser.mutate({ id: u.id, body: { role: e.target.value as Role } }, {
                      onError: (err) => addToast('error', 'مشكلة', (err as Error).message),
                    })}
                    className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                  >
                    <option value="member">عضو</option>
                    <option value="manager">مدير مشروع</option>
                    <option value="admin">أدمن</option>
                  </select>
                  <button
                    onClick={() => updateUser.mutate({ id: u.id, body: { is_active: !u.is_active } }, {
                      onError: (err) => addToast('error', 'مشكلة', (err as Error).message),
                    })}
                    className="rounded-lg border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50"
                  >
                    {u.is_active ? 'إيقاف' : 'تشغيل'}
                  </button>
                  <button
                    onClick={() => {
                      if (confirm(`تمسح ${u.display_name} نهائياً؟`)) {
                        deleteUser.mutate(u.id, { onError: (err) => addToast('error', 'مشكلة', (err as Error).message) });
                      }
                    }}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
      <p className="mt-3 text-xs text-slate-400">
        الأدوار: العضو يشوف الاجتماعات ويرفع ويلخّص. مدير المشروع كمان يسند مهام لـ Odoo. الأدمن كمان يدير المستخدمين وإعدادات Odoo.
      </p>
    </div>
  );
}
