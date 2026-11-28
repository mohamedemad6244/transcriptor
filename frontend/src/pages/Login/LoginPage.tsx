import React, { useState } from 'react';
import { AudioLines, Loader2, LogIn } from 'lucide-react';
import { authStore, apiService } from '../../services/api';
import { LoginResponse } from '../../types';

interface LoginPageProps {
  onLogin: (session: LoginResponse) => void;
}

export default function LoginPage({ onLogin }: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    setBusy(true);
    setError('');
    try {
      const session = await apiService.login(username.trim(), password);
      authStore.set(session.token);
      onLogin(session);
    } catch (err: any) {
      setError(err?.message || 'حصلت مشكلة');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center gap-2 text-indigo-700">
          <AudioLines className="h-10 w-10" />
          <h1 className="text-xl font-bold">تفريغ الاجتماعات</h1>
          <p className="text-xs text-slate-400">سجّل دخول عشان تكمل</p>
        </div>

        <label className="mb-1 block text-sm text-slate-600">اسم المستخدم</label>
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoFocus
          dir="ltr"
          className="mb-4 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
        />

        <label className="mb-1 block text-sm text-slate-600">كلمة السر</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          dir="ltr"
          className="mb-4 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
        />

        {error && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <button
          type="submit"
          disabled={busy || !username.trim() || !password}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />} دخول
        </button>
      </form>
    </div>
  );
}
