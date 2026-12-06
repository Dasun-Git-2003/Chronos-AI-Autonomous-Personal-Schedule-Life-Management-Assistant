export interface User {
  id: string;
  full_name: string;
  email: string;
  timezone: string;
  profile_image?: string | null;
  role?: "user" | "admin";
  is_active: boolean;
  created_at: string;
}

export interface UserPreferences {
  id: string;
  user_id: string;
  wake_up_time: string;
  sleep_time: string;
  working_hours_start: string;
  working_hours_end: string;
  preferred_study_time: string;
  default_task_duration: number;
  break_duration: number;
  daily_email_enabled: boolean;
  daily_email_time: string;
  evening_email_enabled: boolean;
  evening_email_time: string;
  weekly_report_enabled: boolean;
  weekly_report_time: string;
  quiet_hours_start: string;
  quiet_hours_end: string;
  calendar_write_enabled: boolean;
  theme: "dark" | "light";
}

export interface Category {
  id: string;
  name: string;
  color: string;
  icon: string;
}

export type TaskPriority = "Critical" | "High" | "Medium" | "Low";
export type TaskStatus = "Pending" | "Scheduled" | "In Progress" | "Completed" | "Overdue" | "Cancelled";

export interface Task {
  id: string;
  user_id: string;
  title: string;
  description?: string | null;
  category_id?: string | null;
  category?: Category | null;
  priority: TaskPriority;
  priority_score: number;
  status: TaskStatus;
  deadline?: string | null;
  estimated_duration_minutes: number;
  actual_duration_minutes?: number | null;
  scheduled_start?: string | null;
  scheduled_end?: string | null;
  recurrence_rule?: string | null;
  parent_task_id?: string | null;
  completed_at?: string | null;
  postponed_count: number;
  created_at: string;
  updated_at: string;
  subtasks: Task[];
  depends_on_task_ids: string[];
}

export interface SpecialEvent {
  id: string;
  user_id: string;
  contact_id?: string | null;
  title: string;
  event_type: string;
  person_name?: string | null;
  relationship?: string | null;
  event_date: string;
  original_year?: number | null;
  recurrence_rule: string;
  reminder_days: number[];
  leap_day_policy: "feb28" | "mar1";
  notes?: string | null;
  notification_enabled: boolean;
  next_occurrence?: string | null;
  days_remaining?: number | null;
  turning_age?: number | null;
  anniversary_year?: number | null;
}

export interface CalendarEvent {
  id: string;
  user_id: string;
  title: string;
  description?: string | null;
  start_time: string;
  end_time: string;
  all_day: boolean;
  location?: string | null;
  source: string;
  external_event_id?: string | null;
  recurrence_rule?: string | null;
  sync_status: string;
  category?: string | null;
}

export interface ScheduleBlock {
  block_type: "calendar_event" | "task" | "break" | "meal" | "buffer";
  title: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  task_id?: string | null;
  priority?: string | null;
  category?: string | null;
  reason?: string | null;
}

export interface DailyPlan {
  id: string;
  plan_date: string;
  generated_schedule: ScheduleBlock[];
  unscheduled_tasks: Array<{ id: string; title: string; reason: string }>;
  ai_recommendations: string[];
  total_planned_minutes: number;
  status: string;
}

export interface Reminder {
  id: string;
  title: string;
  task_id?: string | null;
  special_event_id?: string | null;
  calendar_event_id?: string | null;
  reminder_time: string;
  notification_channel: string;
  status: string;
  is_urgent: boolean;
  sent_at?: string | null;
}

export interface EmailLog {
  id: string;
  recipient: string;
  subject: string;
  email_type: string;
  delivery_status: string;
  idempotency_key: string;
  provider_message_id?: string | null;
  error_message?: string | null;
  html_body?: string | null;
  sent_at?: string | null;
  created_at: string;
}

export interface Contact {
  id: string;
  name: string;
  relationship?: string | null;
  birthday?: string | null;
  email?: string | null;
  interests?: string | null;
  notes?: string | null;
}

export interface Goal {
  id: string;
  title: string;
  description?: string | null;
  target_date?: string | null;
  progress: number;
  status: string;
}

export interface UserMemory {
  id: string;
  memory_type: string;
  memory_key: string;
  memory_value: string;
  source: string;
  confidence: number;
}

export interface ConversationMessage {
  id: string;
  conversation_id: string;
  role: "user" | "assistant" | "system";
  content: string;
  tool_calls?: Array<{ name: string; status: string; summary?: string }> | null;
  structured_cards?: Array<Record<string, unknown>> | null;
  pending_approval?: { message_id?: string; action: string; summary: string; details?: Record<string, unknown> } | null;
  created_at: string;
}

export interface Conversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  messages: ConversationMessage[];
}

export interface AdminUserRow {
  id: string;
  full_name: string;
  email: string;
  timezone: string;
  role: "user" | "admin";
  is_active: boolean;
  created_at: string;
  tasks_count: number;
  completed_tasks_count: number;
  goals_count: number;
  special_events_count: number;
  memories_count: number;
}

export interface AdminDomainMetric {
  domain: string;
  count: number;
}

export interface AdminTopUser {
  id: string;
  full_name: string;
  email: string;
  role: "user" | "admin";
  tasks_count: number;
  completed_tasks_count: number;
  completion_rate: number;
}

export interface AdminAnalytics {
  total_users: number;
  active_users: number;
  inactive_users: number;
  admin_users: number;
  total_tasks: number;
  completed_tasks: number;
  pending_tasks: number;
  overdue_tasks: number;
  task_completion_rate: number;
  total_goals: number;
  completed_goals: number;
  total_special_events: number;
  total_reminders: number;
  total_emails_sent: number;
  total_memories: number;
  connected_google_accounts: number;
  tasks_by_status: AdminDomainMetric[];
  activity_by_domain: AdminDomainMetric[];
  top_users: AdminTopUser[];
}
