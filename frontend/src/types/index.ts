export type MeetingStatus = 'uploaded' | 'transcribing' | 'transcribed' | 'failed';

export type Role = 'admin' | 'manager' | 'member';

export interface User {
  id: number;
  username: string;
  display_name: string;
  role: Role;
  is_active: boolean;
  created_at: string;
  must_change_password?: boolean;
  odoo_user_id?: number | null;
  odoo_user_name?: string;
  reset_requested_at?: string | null;
  hold_until?: string | null;
  status_reason?: string;
  last_login_at?: string | null;
  odoo_login?: string;
  odoo_key_set?: boolean;
}

export interface UserHistoryTask {
  meeting_id: string;
  meeting_title: string;
  task: string;
  owner?: string | null;
  owner_odoo_user_id?: number | null;
  due?: string | null;
  time?: string | null;
  assigned?: boolean;
  odoo_task_url?: string | null;
  assignee_name?: string | null;
  deadline?: string | null;
  assigned_by?: string | null;
  assigned_at?: string | null;
}

export interface UserHistory {
  stats: { meetings: number; minutes: number; action_items: number; sent_to_odoo: number; assigned_to_them: number };
  meetings: MeetingListItem[];
  tasks: UserHistoryTask[];
  assigned_to_them: UserHistoryTask[];
}

export interface CreatedUser extends User {
  temporary_password: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export interface Segment {
  start: number;
  end: number;
  text: string;
  speaker?: string | null;
  raw?: string | null;
  edited?: boolean;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface ActionItem {
  task: string;
  owner?: string | null;
  odoo_user_id?: number | null;
  due?: string | null;
  time?: string | null;
}

export interface MeetingSummary {
  summary?: string;
  topics?: string[];
  decisions?: string[];
  action_items?: ActionItem[];
  risks?: string[];
  open_questions?: string[];
  next_steps?: string[];
}

export interface Requirement {
  id: string;
  text: string;
  type?: string;
  priority?: string;
  clear?: boolean;
  time?: string | null;
  evidence?: string;
}

export interface MeetingAnalysis {
  requirements?: Requirement[];
  missing?: { area: string; why: string }[];
  unclear?: { item: string; question: string }[];
  conflicts?: { a: string; b: string; time?: string | null }[];
  questions_to_ask?: string[];
}

export interface Assignment {
  task: string;
  odoo_task_id: number;
  odoo_task_url: string;
  assignee_name: string;
  assigned_by: string;
  assigned_at: string;
  deadline?: string | null;
  odoo_stage?: string | null;
  odoo_closed?: boolean | null;
  synced_at?: string | null;
}

export interface MeetingListItem {
  id: string;
  title: string;
  filename: string;
  status: MeetingStatus;
  error?: string | null;
  progress_done: number;
  progress_total: number;
  duration?: number | null;
  has_video: boolean;
  created_at: string;
  summary_excerpt?: string;
  action_items?: number;
  open_action_items?: number;
  has_summary?: boolean;
  decisions?: number;
  requirements?: number;
  unclear?: number;
  speakers?: number;
  has_notes?: boolean;
  chat_count?: number;
  chat_preview?: string;
  project_id?: number | null;
  tags?: string[];
  owner_id?: number | null;
  owner_name?: string;
}

export interface Meeting extends MeetingListItem {
  context: string;
  segments: Segment[];
  segments_en?: Segment[] | null;
  translate_status: '' | 'translating' | 'done' | 'failed';
  translate_error?: string | null;
  notes: string;
  summary?: MeetingSummary | null;
  analysis?: MeetingAnalysis | null;
  chat: ChatMessage[];
  assignments: Assignment[];
  project_id?: number | null;
  tags?: string[];
  diarize?: boolean;
}

export interface OdooSettings {
  url: string;
  db: string;
  username: string;
  api_key_set: boolean;
  langfuse_configured: boolean;
}

export interface OdooProject {
  id: number;
  name: string;
}

export interface OdooUser {
  id: number;
  name: string;
  login: string;
}

export interface DashboardTask {
  meeting_id: string;
  meeting_title: string;
  project_id?: number | null;
  meeting_date?: string | null;
  task: string;
  owner?: string | null;
  owner_odoo_user_id?: number | null;
  due?: string | null;
  time?: string | null;
  assigned: boolean;
  odoo_task_id?: number | null;
  odoo_task_url?: string | null;
  assignee_name?: string | null;
  assigned_by?: string | null;
  assigned_at?: string | null;
  deadline?: string | null;
  odoo_closed?: boolean | null;
  odoo_stage?: string | null;
  synced_at?: string | null;
}

export type ProjectColor = 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky' | 'violet';

export interface Project {
  id: number;
  name: string;
  client: string;
  color: ProjectColor;
  meetings: number;
  minutes: number;
  open_action_items: number;
  odoo_project_id?: number | null;
  odoo_project_name?: string;
  /** Teams on this project. Empty = open to the whole workspace. */
  departments?: { id: number; name: string; color: string }[];
}

export interface SearchResult {
  meeting_id: string;
  meeting_title: string;
  meeting_date: string | null;
  project_id: number | null;
  index: number;
  start: number;
  text: string;
}

export interface ShareLink {
  token: string;
  created_by: string;
  created_at: string | null;
  expires_at: string | null;
  include_transcript: boolean;
}

export interface PublicShare {
  title: string;
  date: string | null;
  duration: number | null;
  summary: {
    summary: string;
    decisions: string[];
    action_items: { task: string; owner?: string | null; due?: string | null }[];
    risks: string[];
    open_questions: string[];
    next_steps: string[];
  } | null;
  transcript: { start: number; text: string; speaker?: string | null }[] | null;
  expires_at: string | null;
}

export interface Glossary {
  terms: string[];
  env_terms: string[];
}

export interface AppSettingField {
  value: string | number | boolean | null;
  is_set: boolean | null;   // secrets: only whether a value exists
  source: 'settings' | '.env';
  kind: string;
}

export type AppSettings = Record<string, AppSettingField>;

export interface CostSettings {
  transcribe_price_per_minute: number;
  llm_price_input_per_1m: number;
  llm_price_output_per_1m: number;
  transcribe_model: string;
  llm_model: string;
}

export interface TaskDraft {
  task: string;
  markdown: string;
  ai: boolean;
}

export interface ProjectProgress {
  total: number;
  done: number;
  meeting_tasks: number;
  meeting_tasks_done: number;
}

export interface CostSummary {
  audio_minutes: number;
  input_tokens: number;
  output_tokens: number;
  transcribe_cost: number | null;
  llm_cost: number | null;
  total_cost: number | null;
  prices_configured: { transcribe: boolean; llm: boolean };
}

export interface OpenTask {
  meeting_id: string;
  meeting_title: string;
  task: string;
  owner?: string | null;
  due?: string | null;
  time?: string | null;
}

export interface DigestOutcome {
  kind: 'decision' | 'task' | 'question';
  text: string;
  meeting_id: string;
  meeting_title: string;
  project_id: number | null;
  owner?: string | null;
  due?: string | null;
  time?: string | null;
}

export interface WeeklyDigest {
  start: string;
  end: string;
  outcomes: DigestOutcome[];
}

export interface Overview {
  totals: {
    meetings: number;
    transcribed: number;
    in_progress: number;
    failed: number;
    hours: number;
    open_tasks: number;
    projects_this_week?: number;
    open_questions?: number;
    overdue_tasks: number;
    due_this_week: number;
  };
  weekly: { week: string; meetings: number; minutes: number }[];
  cost_this_month: CostSummary;
  open_questions?: { meeting_id: string; meeting_title: string; text: string }[];
  recent_meetings: MeetingListItem[];
  open_tasks: OpenTask[];
  insights?: OverviewInsights;
}

export interface OverviewInsights {
  avg_minutes: number;
  no_summary: number;
  no_analysis: number;
  no_project: number;
  action_items: number;
  tasks_no_owner: number;
  tasks_no_due: number;
  sent_to_odoo: number;
  done_in_odoo: number;
  unclear: number;
  conflicts: number;
  risks: number;
  top_owners: { name: string; tasks: number }[];
  top_project: { id: number; name: string; minutes: number } | null;
}
