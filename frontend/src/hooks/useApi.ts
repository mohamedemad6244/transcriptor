import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiService, MeetingPatch, ProjectBody } from '../services/api';
import { AppSettings, CostSettings, DashboardTask, ProjectProgress, UserHistory, Glossary, Project, SearchResult, ShareLink, Meeting, MeetingListItem, Overview, OdooProject, OdooSettings, OdooUser, Role, User } from '../types';

const isActive = (status?: string) => status === 'uploaded' || status === 'transcribing';

// ---------- auth + users ----------

export function useLogin() {
  return useMutation({
    mutationFn: ({ username, password }: { username: string; password: string }) =>
      apiService.login(username, password),
  });
}

export function useUsers(enabled: boolean) {
  return useQuery<User[]>({ queryKey: ['users'], queryFn: () => apiService.getUsers(), enabled });
}

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { username: string; display_name: string; password?: string; role: Role; odoo_user_id?: number | null; odoo_user_name?: string }) =>
      apiService.createUser(body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });
}

export function useSetUserStatus() {
  const queryClient = useQueryClient();
  return useMutation<User, Error, { id: number; action: 'hold' | 'block' | 'activate'; until?: string; reason?: string }>({
    mutationFn: ({ id, ...body }) => apiService.setUserStatus(id, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });
}

export function useUserHistory(userId: number | null) {
  return useQuery<UserHistory>({
    queryKey: ['user-history', userId],
    queryFn: () => apiService.getUserHistory(userId!),
    enabled: userId !== null,
  });
}

export function useResetPassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: number) => apiService.resetPassword(userId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<{ display_name: string; role: Role; is_active: boolean; password: string; odoo_user_id: number | null; odoo_user_name: string; clear_odoo_user: boolean }> }) =>
      apiService.updateUser(id, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });
}

export function useDeleteUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => apiService.deleteUser(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });
}

// ---------- dashboard ----------

export function useWeeklyDigest() {
  return useQuery({ queryKey: ['overview', 'digest'], queryFn: apiService.getWeeklyDigest });
}

export function useOverview() {
  return useQuery<Overview>({
    queryKey: ['overview'],
    queryFn: () => apiService.getOverview(),
    refetchOnWindowFocus: false,
    // keep the "in progress" counter and recent meetings live while something transcribes
    refetchInterval: (query) => ((query.state.data?.totals.in_progress ?? 0) > 0 ? 4000 : false),
  });
}

// ---------- meetings ----------

export function useMeetings() {
  return useQuery<MeetingListItem[]>({
    queryKey: ['meetings'],
    queryFn: () => apiService.getMeetings(),
    refetchOnWindowFocus: false,
    refetchInterval: (query) => (query.state.data?.some((m) => isActive(m.status)) ? 3000 : false),
  });
}

export function useMeeting(id: string) {
  return useQuery<Meeting>({
    queryKey: ['meeting', id],
    queryFn: () => apiService.getMeeting(id),
    refetchOnWindowFocus: false,
    refetchInterval: (query) =>
      isActive(query.state.data?.status) || query.state.data?.translate_status === 'translating' ? 2000 : false,
  });
}

export function useUploadMeeting() {
  const queryClient = useQueryClient();
  return useMutation<Meeting, Error, { file: File; context: string; projectId?: number | null; diarize?: boolean; departmentId?: number | null }>({
    mutationFn: ({ file, context, projectId, diarize, departmentId }) => apiService.uploadMeeting(file, context, projectId, diarize, departmentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meetings'] });
      queryClient.invalidateQueries({ queryKey: ['overview'] });
    },
  });
}

export function useDeleteMeeting() {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: (id) => apiService.deleteMeeting(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meetings'] });
      queryClient.invalidateQueries({ queryKey: ['overview'] });
    },
  });
}

// Mutations that return the full updated meeting write it straight into the cache.
function useMeetingMutation<V>(mutationFn: (v: V) => Promise<Meeting>) {
  const queryClient = useQueryClient();
  return useMutation<Meeting, Error, V>({
    mutationFn,
    onSuccess: (meeting) => {
      queryClient.setQueryData(['meeting', meeting.id], meeting);
      queryClient.invalidateQueries({ queryKey: ['dashboard-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['meetings'] });
      queryClient.invalidateQueries({ queryKey: ['overview'] });
    },
  });
}

export const useSaveNotes = (id: string) => useMeetingMutation<string>((notes) => apiService.saveNotes(id, notes));
export const useCreateSummary = (id: string) => useMeetingMutation<void>(() => apiService.createSummary(id));
export const useCreateAnalysis = (id: string) => useMeetingMutation<void>(() => apiService.createAnalysis(id));
export const useTranslate = (id: string) => useMeetingMutation<void>(() => apiService.translate(id));
export const useRetry = (id: string) => useMeetingMutation<void>(() => apiService.retry(id));
export const useClearChat = (id: string) => useMeetingMutation<void>(() => apiService.clearChat(id));
export const useUpdateMeeting = (id: string) =>
  useMeetingMutation<MeetingPatch>((body) => apiService.updateMeeting(id, body));

// ---------- projects / search / sharing ----------

export function useProjects() {
  return useQuery<Project[]>({ queryKey: ['projects'], queryFn: () => apiService.getProjects(), staleTime: 30000 });
}

export function useSaveProject() {
  const queryClient = useQueryClient();
  return useMutation<Project, Error, ProjectBody>({
    mutationFn: (body) => apiService.saveProject(body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['projects'] }),
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();
  return useMutation<void, Error, number>({
    mutationFn: (id) => apiService.deleteProject(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['meetings'] });
    },
  });
}

export function useSearch(q: string, projectId?: number | null) {
  return useQuery<SearchResult[]>({
    queryKey: ['search', q, projectId ?? null],
    queryFn: () => apiService.search(q, projectId),
    enabled: q.trim().length >= 2,
    staleTime: 10000,
  });
}

export function useShares(meetingId: string, enabled: boolean) {
  return useQuery<ShareLink[]>({ queryKey: ['shares', meetingId], queryFn: () => apiService.getShares(meetingId), enabled });
}

export function useCreateShare(meetingId: string) {
  const queryClient = useQueryClient();
  return useMutation<ShareLink, Error, { days: number | null; include_transcript: boolean }>({
    mutationFn: (body) => apiService.createShare(meetingId, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['shares', meetingId] }),
  });
}

export function useRevokeShare(meetingId: string) {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: (token) => apiService.revokeShare(token),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['shares', meetingId] }),
  });
}
export const useUpdateSegment = (id: string) =>
  useMeetingMutation<{ index: number; text: string }>(({ index, text }) => apiService.updateSegment(id, index, text));

// ---------- glossary / settings ----------

export function useGlossary() {
  return useQuery<Glossary>({ queryKey: ['glossary'], queryFn: () => apiService.getGlossary() });
}

export function useSaveGlossary() {
  const queryClient = useQueryClient();
  return useMutation<Glossary, Error, string[]>({
    mutationFn: (terms) => apiService.saveGlossary(terms),
    onSuccess: (data) => queryClient.setQueryData(['glossary'], data),
  });
}

export function useAddGlossaryTerm() {
  const queryClient = useQueryClient();
  return useMutation<Glossary, Error, string>({
    mutationFn: (term) => apiService.addGlossaryTerm(term),
    onSuccess: (data) => queryClient.setQueryData(['glossary'], data),
  });
}

export function useProjectProgress(enabled: boolean) {
  return useQuery<Record<string, ProjectProgress>>({
    queryKey: ['project-progress'],
    queryFn: () => apiService.getProjectProgress(),
    enabled,
    staleTime: 60000,
    retry: 0,
  });
}

export function useAppSettings() {
  return useQuery<AppSettings>({ queryKey: ['app-settings'], queryFn: () => apiService.getAppSettings() });
}

export function useSaveAppSettings() {
  const queryClient = useQueryClient();
  return useMutation<AppSettings, Error, Record<string, string | boolean>>({
    mutationFn: (values) => apiService.saveAppSettings(values),
    onSuccess: (data) => {
      queryClient.setQueryData(['app-settings'], data);
      queryClient.invalidateQueries({ queryKey: ['cost-settings'] });
      queryClient.invalidateQueries({ queryKey: ['overview'] });
      queryClient.invalidateQueries({ queryKey: ['odoo-settings'] });
    },
  });
}

export function useCostSettings() {
  return useQuery<CostSettings>({ queryKey: ['cost-settings'], queryFn: () => apiService.getCostSettings() });
}

export const useRenameSpeakers = (id: string) =>
  useMeetingMutation<Record<string, string>>((renames) => apiService.renameSpeakers(id, renames));

export function useAsk(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['ask', id],
    scope: { id: 'ask-' + id },
    mutationFn: (question: string) => apiService.ask(id, question),
    onSuccess: ({ chat }) => {
      queryClient.setQueryData<Meeting>(['meeting', id], previous => previous && { ...previous, chat });
      return queryClient.invalidateQueries({ queryKey: ['meetings'] });
    },
  });
}

// ---------- odoo + dashboard ----------

export function useOdooSettings(enabled: boolean) {
  return useQuery<OdooSettings>({ queryKey: ['odoo-settings'], queryFn: () => apiService.getOdooSettings(), enabled });
}

export function useSaveOdooSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { url: string; db: string; username: string; api_key: string }) =>
      apiService.saveOdooSettings(body),
    onSuccess: (data) => queryClient.setQueryData(['odoo-settings'], data),
  });
}

export function useTestOdoo() {
  return useMutation({ mutationFn: () => apiService.testOdoo() });
}

export function useOdooProjects(enabled: boolean) {
  return useQuery<OdooProject[]>({ queryKey: ['odoo-projects'], queryFn: () => apiService.getOdooProjects(), enabled });
}

export function useOdooUsers(enabled: boolean) {
  return useQuery<OdooUser[]>({ queryKey: ['odoo-users'], queryFn: () => apiService.getOdooUsers(), enabled });
}

export function useDashboardTasks(enabled: boolean) {
  return useQuery<DashboardTask[]>({ queryKey: ['dashboard-tasks'], queryFn: () => apiService.getDashboardTasks(), enabled });
}

export function useAssignTasks() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ meetingId, body }: {
      meetingId: string;
      body: { project_id: number; items: { task: string; description?: string; odoo_user_id?: number | null; assignee_name?: string; due?: string | null }[] };
    }) => apiService.assignTasks(meetingId, body),
    onSuccess: (meeting) => {
      queryClient.setQueryData(['meeting', meeting.id], meeting);
      queryClient.invalidateQueries({ queryKey: ['dashboard-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['overview'] });
      queryClient.invalidateQueries({ queryKey: ['meetings'] });
    },
  });
}
