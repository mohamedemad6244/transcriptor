// Workspaces, roles, departments and members, plus the useAccess() hook.
// The backend decides; this only hides what a person cannot use.
import React, { createContext, useContext } from 'react';
import axios from 'axios';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_URL, authStore } from './api';

export type Reach = 'own' | 'department' | 'heads' | 'all';

export interface WorkspaceInfo {
  id: number; code: string; name: string; color: string; odoo_enabled: boolean; managers_see_all: boolean; role: string;
  owner?: { id: number; name: string; username: string } | null;
}

export interface AccessMe {
  workspace: WorkspaceInfo | null;
  workspaces: WorkspaceInfo[];
  role: { id: number | null; name: string; is_admin: boolean; is_manager: boolean };
  department: { id: number; name: string; color: string } | null;
  departments?: MemberDepartment[];
  is_head: boolean;
  sees_all: boolean;
  odoo_enabled: boolean;
  server_admin: boolean;
  permissions: Record<string, Reach>;
}

export interface ActionInfo { key: string; group: string; label: string; reach: boolean; odoo: boolean }
export interface RoleInfo {
  id: number; name: string; description: string; color: string; is_system: boolean; is_manager: boolean;
  permissions: Record<string, Reach | true>; people: number;
}
export interface DepartmentInfo {
  id: number; name: string; color: string; people: number; meetings: number; heads: { id: number; name: string }[];
  projects?: { id: number; name: string; color: string }[];
}
export interface MemberDepartment { id: number; name: string; color: string; is_head: boolean }
export interface MemberInfo {
  user_id: number; username: string; display_name: string; is_active: boolean; odoo_user_name: string;
  role: { id: number; name: string; color: string; is_system: boolean; is_manager: boolean } | null;
  department: { id: number; name: string; color: string } | null;
  departments: MemberDepartment[];
  is_head: boolean; sees_all: boolean;
}

const api = axios.create({ baseURL: API_URL });
api.interceptors.request.use((config) => {
  const token = authStore.token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

async function call<T>(p: Promise<{ data: T }>): Promise<T> {
  try {
    return (await p).data;
  } catch (error: any) {
    const detail = error?.response?.data?.detail;
    throw new Error(typeof detail === 'string' ? detail : error?.message || 'Something went wrong');
  }
}

export const accessApi = {
  me: () => call<AccessMe>(api.get('/access/me')),
  actions: () => call<{ reaches: Reach[]; actions: ActionInfo[] }>(api.get('/permissions')),
  createWorkspace: (body: { name: string; color: string; with_departments: boolean }) =>
    call<WorkspaceInfo & { token: string }>(api.post('/workspaces', body)),
  switchWorkspace: (id: number) => call<{ token: string }>(api.post(`/workspaces/${id}/switch`)),
  updateWorkspace: (body: Partial<Pick<WorkspaceInfo, 'name' | 'color' | 'odoo_enabled' | 'managers_see_all'>>) =>
    call<WorkspaceInfo>(api.put('/workspaces/current', body)),
  moveOwnership: (userId: number) => call<WorkspaceInfo>(api.put('/workspaces/current/owner', { user_id: userId })),
  roles: () => call<RoleInfo[]>(api.get('/roles')),
  createRole: (body: Partial<RoleInfo>) => call<RoleInfo>(api.post('/roles', body)),
  updateRole: (id: number, body: Partial<RoleInfo>) => call<RoleInfo>(api.put(`/roles/${id}`, body)),
  deleteRole: (id: number, moveTo?: number) =>
    call<{ deleted: boolean }>(api.delete(`/roles/${id}`, { params: moveTo ? { move_to: moveTo } : {} })),
  departments: () => call<DepartmentInfo[]>(api.get('/departments')),
  createDepartment: (body: { name: string; color: string }) => call<DepartmentInfo>(api.post('/departments', body)),
  updateDepartment: (id: number, body: { name: string; color: string }) => call<DepartmentInfo>(api.put(`/departments/${id}`, body)),
  deleteDepartment: (id: number) => call<{ deleted: boolean }>(api.delete(`/departments/${id}`)),
  members: () => call<MemberInfo[]>(api.get('/members')),
  setProjectTeams: (projectId: number, departments: number[]) =>
    call<unknown>(api.put(`/projects/${projectId}/departments`, { departments })),
  updateMember: (userId: number, body: Partial<{ role_id: number; department_id: number; is_head: boolean; sees_all: boolean;
    departments: { id: number; is_head: boolean }[] }>) =>
    call<MemberInfo>(api.put(`/members/${userId}`, body)),
  addMember: (body: { username: string; role_id: number; department_id?: number | null }) =>
    call<MemberInfo>(api.post('/members', body)),
  removeMember: (userId: number) => call<{ removed: boolean }>(api.delete(`/members/${userId}`)),
};

/** Use a new workspace token and reload so every page refetches for that workspace. */
export function enterWorkspace(token: string) {
  authStore.set(token);
  window.location.assign('/');
}

// ---------- hook ----------

interface AccessValue {
  me: AccessMe | undefined;
  loading: boolean;
  can: (action: string) => boolean;
  reach: (action: string) => Reach | undefined;
  odooOn: boolean;
  isAdmin: boolean;
  refresh: () => void;
}

const AccessContext = createContext<AccessValue | null>(null);

export function AccessProvider({ children }: { children: React.ReactNode }) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['access-me'], queryFn: accessApi.me, staleTime: 30000 });
  const me = query.data;
  const value: AccessValue = {
    me,
    loading: query.isLoading,
    // The backend already includes every action for Admins and drops Odoo actions while Odoo is off.
    can: (action) => Boolean(me?.permissions[action]),
    reach: (action) => me?.permissions[action],
    odooOn: Boolean(me?.odoo_enabled),
    isAdmin: Boolean(me?.role.is_admin),
    refresh: () => { client.invalidateQueries({ queryKey: ['access-me'] }); },
  };
  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

export function useAccess(): AccessValue {
  const value = useContext(AccessContext);
  if (!value) throw new Error('useAccess must be inside AccessProvider');
  return value;
}

// ---------- data hooks for the Team pages ----------

export function useRoles() { return useQuery({ queryKey: ['roles'], queryFn: accessApi.roles }); }
export function useDepartments() { return useQuery({ queryKey: ['departments'], queryFn: accessApi.departments }); }
export function useMembers() { return useQuery({ queryKey: ['members'], queryFn: accessApi.members }); }
export function useActions() { return useQuery({ queryKey: ['permission-actions'], queryFn: accessApi.actions, staleTime: Infinity }); }

export function useAccessMutation<A, R>(fn: (args: A) => Promise<R>, keys: string[][]) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => { keys.forEach((queryKey) => client.invalidateQueries({ queryKey })); },
  });
}
