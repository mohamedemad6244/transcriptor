import axios from 'axios';
import {
  AppSettings, CostSettings, CreatedUser, ProjectProgress, TaskDraft, UserHistory, DashboardTask, Glossary, Project, PublicShare, SearchResult, ShareLink, LoginResponse, Meeting, MeetingListItem, Overview, OdooProject, OdooSettings, OdooUser, Role, User,
} from '../types';

export const API_URL: string = (import.meta as any).env?.VITE_API_URL || 'http://127.0.0.1:8000';

const TOKEN_KEY = 'tr_token';

export const authStore = {
  get token(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  },
  set(token: string) {
    localStorage.setItem(TOKEN_KEY, token);
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
  },
};

export const api = axios.create({ baseURL: API_URL });

api.interceptors.request.use((config) => {
  const token = authStore.token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401 && !String(error?.config?.url || '').includes('/auth/login')) {
      authStore.clear();
      window.dispatchEvent(new Event('tr:logout'));
    }
    return Promise.reject(error);
  },
);

// Turn the backend error body into a readable message
function fail(error: any): never {
  const detail = error?.response?.data?.detail;
  throw new Error(typeof detail === 'string' ? detail : error?.message || 'Something went wrong');
}

export interface ProjectBody {
  id?: number;
  name: string;
  client: string;
  color: string;
  odoo_project_id?: number | null;
  odoo_project_name?: string;
  departments?: number[];
}

export interface MeetingPatch {
  title?: string;
  context?: string;
  project_id?: number | null;
  clear_project?: boolean;
  tags?: string[];
}

export const apiService = {
  // ---------- auth ----------
  async login(username: string, password: string, workspace = ''): Promise<LoginResponse> {
    try {
      return (await api.post('/auth/login', { username, password, workspace })).data;
    } catch (e) { return fail(e); }
  },

  async me(): Promise<User> {
    return (await api.get('/auth/me')).data;
  },

  async saveMyOdooKey(login: string, apiKey: string): Promise<User> {
    try {
      return (await api.put('/auth/me/odoo-key', { login, api_key: apiKey })).data;
    } catch (e) { return fail(e); }
  },

  async removeMyOdooKey(): Promise<User> {
    try {
      return (await api.delete('/auth/me/odoo-key')).data;
    } catch (e) { return fail(e); }
  },

  async changePassword(oldPassword: string, newPassword: string): Promise<User> {
    try {
      return (await api.put('/auth/me/password', { old_password: oldPassword, new_password: newPassword })).data;
    } catch (e) { return fail(e); }
  },

  async getUsers(): Promise<User[]> {
    return (await api.get('/auth/users')).data.data;
  },

  async createUser(body: { username: string; display_name: string; password?: string; role: Role; odoo_user_id?: number | null; odoo_user_name?: string }): Promise<CreatedUser> {
    try {
      return (await api.post('/auth/users', body)).data;
    } catch (e) { return fail(e); }
  },

  async updateUser(id: number, body: Partial<{ display_name: string; role: Role; is_active: boolean; password: string; odoo_user_id: number | null; odoo_user_name: string; clear_odoo_user: boolean }>): Promise<User> {
    try {
      return (await api.put(`/auth/users/${id}`, body)).data;
    } catch (e) { return fail(e); }
  },

  async deleteUser(id: number): Promise<void> {
    try {
      await api.delete(`/auth/users/${id}`);
    } catch (e) { return fail(e); }
  },

  // ---------- dashboard ----------
  async getWeeklyDigest(): Promise<import('../types').WeeklyDigest> {
    try { return (await api.get('/dashboard/digest')).data; } catch (e) { return fail(e); }
  },
  async getOverview(): Promise<Overview> {
    try { return (await api.get('/dashboard/overview')).data; } catch (e) { return fail(e); }
  },

  // ---------- meetings ----------
  async getMeetings(): Promise<MeetingListItem[]> {
    const { data } = await api.get('/meetings');
    return data.data;
  },

  async getMeeting(id: string): Promise<Meeting> {
    const { data } = await api.get(`/meetings/${id}`);
    return data;
  },

  async uploadMeeting(file: File, context: string, projectId?: number | null, diarize = false, departmentId?: number | null): Promise<Meeting> {
    const form = new FormData();
    form.append('file', file);
    form.append('context', context);
    if (projectId) form.append('project_id', String(projectId));
    if (diarize) form.append('diarize', 'true');
    if (departmentId) form.append('department_id', String(departmentId));
    try {
      const { data } = await api.post('/meetings', form);
      return data;
    } catch (e) { return fail(e); }
  },

  async updateMeeting(id: string, body: MeetingPatch): Promise<Meeting> {
    try { return (await api.patch(`/meetings/${id}`, body)).data; } catch (e) { return fail(e); }
  },

  async updateSegment(id: string, index: number, text: string): Promise<Meeting> {
    try { return (await api.patch(`/meetings/${id}/segments/${index}`, { text })).data; } catch (e) { return fail(e); }
  },

  // ---------- settings ----------
  async getGlossary(): Promise<Glossary> {
    try { return (await api.get('/settings/glossary')).data; } catch (e) { return fail(e); }
  },

  async saveGlossary(terms: string[]): Promise<Glossary> {
    try { return (await api.put('/settings/glossary', { terms })).data; } catch (e) { return fail(e); }
  },

  async addGlossaryTerm(term: string): Promise<Glossary> {
    try { return (await api.post('/settings/glossary/terms', { term })).data; } catch (e) { return fail(e); }
  },

  async getAppSettings(): Promise<AppSettings> {
    try { return (await api.get('/settings/app')).data; } catch (e) { return fail(e); }
  },

  async saveAppSettings(values: Record<string, string | boolean>): Promise<AppSettings> {
    try { return (await api.put('/settings/app', values)).data; } catch (e) { return fail(e); }
  },

  async getCostSettings(): Promise<CostSettings> {
    try { return (await api.get('/settings/costs')).data; } catch (e) { return fail(e); }
  },

  async deleteMeeting(id: string): Promise<void> {
    await api.delete(`/meetings/${id}`);
  },

  async updateActionItem(id: string, index: number, body: { owner?: string; odoo_user_id?: number | null; clear_odoo_user?: boolean; due?: string }): Promise<Meeting> {
    try { return (await api.patch(`/meetings/${id}/action-items/${index}`, body)).data; } catch (e) { return fail(e); }
  },

  async saveNotes(id: string, notes: string): Promise<Meeting> {
    const { data } = await api.put(`/meetings/${id}/notes`, { notes });
    return data;
  },

  async createSummary(id: string): Promise<Meeting> {
    try { return (await api.post(`/meetings/${id}/summary`)).data; } catch (e) { return fail(e); }
  },

  async createAnalysis(id: string): Promise<Meeting> {
    try { return (await api.post(`/meetings/${id}/analysis`)).data; } catch (e) { return fail(e); }
  },

  async retry(id: string): Promise<Meeting> {
    try { return (await api.post(`/meetings/${id}/retry`)).data; } catch (e) { return fail(e); }
  },

  async translate(id: string): Promise<Meeting> {
    try { return (await api.post(`/meetings/${id}/translate`)).data; } catch (e) { return fail(e); }
  },

  async ask(id: string, question: string): Promise<{ answer: string; chat: Meeting['chat'] }> {
    try { return (await api.post(`/meetings/${id}/ask`, { question })).data; } catch (e) { return fail(e); }
  },

  async clearChat(id: string): Promise<Meeting> {
    return (await api.delete(`/meetings/${id}/chat`)).data;
  },

  async renameSpeakers(id: string, renames: Record<string, string>): Promise<Meeting> {
    try { return (await api.put(`/meetings/${id}/speakers`, { renames })).data; } catch (e) { return fail(e); }
  },

  mediaUrl(id: string): string {
    // <video> cannot send headers, so the token goes in the query
    return `${API_URL}/meetings/${id}/media?token=${encodeURIComponent(authStore.token || '')}`;
  },

  // ---------- projects ----------
  async getProjects(): Promise<Project[]> {
    try { return (await api.get('/projects')).data; } catch (e) { return fail(e); }
  },

  /** Login page "forgot password": public, always answers ok. */
  async requestPasswordReset(username: string, workspace = ""): Promise<void> {
    try { await axios.post(`${API_URL}/auth/password-reset-requests`, { username, workspace }); } catch (e) { fail(e); }
  },

  async setUserStatus(userId: number, body: { action: 'hold' | 'block' | 'activate'; until?: string; reason?: string }): Promise<User> {
    try { return (await api.post(`/auth/users/${userId}/status`, body)).data; } catch (e) { return fail(e); }
  },

  async getUserHistory(userId: number): Promise<UserHistory> {
    try { return (await api.get(`/auth/users/${userId}/history`)).data; } catch (e) { return fail(e); }
  },

  async resetPassword(userId: number): Promise<CreatedUser> {
    try { return (await api.post(`/auth/users/${userId}/reset-password`)).data; } catch (e) { return fail(e); }
  },

  async saveProject(body: ProjectBody): Promise<Project> {
    try {
      const { id, ...rest } = body;
      return (id ? await api.put(`/projects/${id}`, rest) : await api.post('/projects', rest)).data;
    } catch (e) { return fail(e); }
  },

  async deleteProject(id: number): Promise<void> {
    try { await api.delete(`/projects/${id}`); } catch (e) { fail(e); }
  },

  // ---------- search ----------
  async search(q: string, projectId?: number | null): Promise<SearchResult[]> {
    try {
      const params: Record<string, string> = { q };
      if (projectId) params.project_id = String(projectId);
      return (await api.get('/search', { params })).data.results;
    } catch (e) { return fail(e); }
  },

  // ---------- sharing ----------
  async getShares(meetingId: string): Promise<ShareLink[]> {
    try { return (await api.get(`/meetings/${meetingId}/shares`)).data; } catch (e) { return fail(e); }
  },

  async createShare(meetingId: string, body: { days: number | null; include_transcript: boolean }): Promise<ShareLink> {
    try { return (await api.post(`/meetings/${meetingId}/shares`, body)).data; } catch (e) { return fail(e); }
  },

  async revokeShare(token: string): Promise<void> {
    try { await api.delete(`/shares/${token}`); } catch (e) { fail(e); }
  },

  /** Public page: plain request without the login token. */
  async getPublicShare(token: string): Promise<PublicShare> {
    try { return (await axios.get(`${API_URL}/public/shares/${token}`)).data; } catch (e) { return fail(e); }
  },

  shareUrl(token: string): string {
    return `${window.location.origin}/share/${token}`;
  },

  async downloadExport(id: string, format: 'md' | 'txt' | 'docx'): Promise<void> {
    const { data } = await api.get(`/meetings/${id}/export`, { params: { format }, responseType: 'blob' });
    const url = URL.createObjectURL(data);
    const link = document.createElement('a');
    link.href = url;
    link.download = `meeting-${id}.${format}`;
    link.click();
    URL.revokeObjectURL(url);
  },

  // ---------- odoo + dashboard ----------
  async getOdooSettings(): Promise<OdooSettings> {
    try { return (await api.get('/odoo/settings')).data; } catch (e) { return fail(e); }
  },

  async saveOdooSettings(body: { url: string; db: string; username: string; api_key: string }): Promise<OdooSettings> {
    try { return (await api.put('/odoo/settings', body)).data; } catch (e) { return fail(e); }
  },

  async testOdoo(): Promise<{ ok: boolean; server_version: string; uid: number }> {
    try { return (await api.post('/odoo/test')).data; } catch (e) { return fail(e); }
  },

  async getOdooProjects(): Promise<OdooProject[]> {
    try { return (await api.get('/odoo/projects')).data.data; } catch (e) { return fail(e); }
  },

  async getOdooUsers(): Promise<OdooUser[]> {
    try { return (await api.get('/odoo/users')).data.data; } catch (e) { return fail(e); }
  },

  async getTaskDrafts(meetingId: string, tasks: string[], useAi = true): Promise<TaskDraft[]> {
    try {
      return (await api.post('/odoo/task-drafts', { meeting_id: meetingId, tasks, app_url: window.location.origin, use_ai: useAi })).data.drafts;
    } catch (e) { return fail(e); }
  },

  async getProjectProgress(): Promise<Record<string, ProjectProgress>> {
    try { return (await api.get('/odoo/project-progress')).data; } catch (e) { return fail(e); }
  },

  async getDashboardTasks(): Promise<DashboardTask[]> {
    try { return (await api.get('/dashboard/tasks')).data.data; } catch (e) { return fail(e); }
  },

  async sendOdooEmail(body: { to: string; odoo_user_id?: number | null; subject: string; message: string }): Promise<{ state: string; to: string; from: string }> {
    try { return (await api.post('/odoo/send-email', body)).data; } catch (e) { return fail(e); }
  },

  async sendOdooChat(odooUserId: number, message: string): Promise<{ to: string }> {
    try { return (await api.post('/odoo/send-chat', { odoo_user_id: odooUserId, message })).data; } catch (e) { return fail(e); }
  },

  async getOdooSender(): Promise<{ email: string; name: string } | null> {
    try { return (await api.get('/odoo/sender')).data; } catch { return null; }
  },

  async getOdooUserEmail(id: number): Promise<string> {
    try { return (await api.get(`/odoo/users/${id}/email`)).data.email; } catch { return ''; }
  },

  async syncOdooTasks(): Promise<{ total: number; done: number; removed: number; synced_at: string }> {
    try { return (await api.post('/odoo/tasks/sync')).data; } catch (e) { return fail(e); }
  },

  async assignTasks(meetingId: string, body: {
    project_id: number;
    items: { task: string; description?: string; odoo_user_id?: number | null; assignee_name?: string; due?: string | null }[];
  }): Promise<Meeting> {
    try { return (await api.post(`/odoo/assign/${meetingId}`, body)).data; } catch (e) { return fail(e); }
  },

  async unassignTask(meetingId: string, task: string): Promise<Meeting> {
    try { return (await api.delete(`/odoo/assign/${meetingId}`, { params: { task } })).data; } catch (e) { return fail(e); }
  },
};
