import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Bell,
  Bot,
  Briefcase,
  Cake,
  Calendar as CalendarIcon,
  CalendarClock,
  Check,
  Clock,
  FastForward,
  Gift,
  Heart,
  Laptop,
  Mail,
  MoreHorizontal,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SkipForward,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import overviewSunriseBanner from "@/assets/overview-sunrise-banner.jpg";
import { useAuth } from "@/contexts/AuthContext";
import { cn, formatDateShort, formatTimeShort } from "@/lib/utils";
import { apiFetch } from "@/services/api";
import type { CalendarEvent, DailyPlan, Reminder, SpecialEvent, Task } from "@/types";

type TaskTabFilter = "active" | "urgent" | "skipped" | "completed";

function getGreetingPrefix(hour: number): string {
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

function addOneDayIso(existingIso?: string | null): string {
  const base = existingIso ? new Date(existingIso) : new Date();
  const safeBase = Number.isNaN(base.getTime()) ? new Date() : base;
  safeBase.setDate(safeBase.getDate() + 1);
  return safeBase.toISOString();
}

function getBlockAccent(title: string, idx: number): { bar: string; icon: React.ComponentType<{ className?: string }> } {
  const lower = title.toLowerCase();
  if (/routine|gym|run|workout/.test(lower)) return { bar: "bg-emerald-400", icon: Zap };
  if (/ml|study|assignment|course|vision/.test(lower)) return { bar: "bg-sky-400", icon: Laptop };
  if (/project|dev|code|ai/.test(lower)) return { bar: "bg-violet-400", icon: Briefcase };
  if (/meeting|sync|team/.test(lower)) return { bar: "bg-pink-400", icon: Users };
  const palette = ["bg-emerald-400", "bg-sky-400", "bg-violet-400", "bg-pink-400", "bg-amber-400"];
  return { bar: palette[idx % palette.length], icon: Clock };
}

function getSpecialDateAppearance(se: SpecialEvent) {
  const lower = `${se.title} ${se.event_type}`.toLowerCase();
  if (lower.includes("anniversary")) {
    return {
      icon: Heart,
      badgeCls: "bg-pink-500/20 text-pink-300 border-pink-500/35",
    };
  }
  if (lower.includes("father") || lower.includes("birthday")) {
    return {
      icon: Cake,
      badgeCls: "bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/35",
    };
  }
  return {
    icon: Gift,
    badgeCls: "bg-violet-500/20 text-violet-300 border-violet-500/35",
  };
}

export function OverviewPage() {
  const { user, preferences } = useAuth();
  const qc = useQueryClient();

  const [tab, setTab] = useState<TaskTabFilter>("active");
  const [globalSearch, setGlobalSearch] = useState("");
  const [taskSearch, setTaskSearch] = useState("");
  const [quickTitle, setQuickTitle] = useState("");
  const [quickPriority, setQuickPriority] = useState<"High" | "Medium" | "Critical">("High");
  const [openMenuTaskId, setOpenMenuTaskId] = useState<string | null>(null);
  const [skippedBlocks, setSkippedBlocks] = useState<Record<string, boolean>>({});
  const [completedBlocks, setCompletedBlocks] = useState<Record<string, boolean>>({});

  const { data: rawTasks } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiFetch<Task[]>("/tasks"),
  });

  const { data: rawCalEvents } = useQuery({
    queryKey: ["calendar-events"],
    queryFn: () => apiFetch<CalendarEvent[]>("/calendar/events"),
  });

  const { data: rawUpcomingSpecials } = useQuery({
    queryKey: ["special-events-upcoming"],
    queryFn: () => apiFetch<SpecialEvent[]>("/special-events/upcoming?days=60"),
  });

  const { data: rawReminders } = useQuery({
    queryKey: ["reminders"],
    queryFn: () => apiFetch<Reminder[]>("/reminders"),
  });

  const { data: todayPlan } = useQuery({
    queryKey: ["today-plan"],
    queryFn: () => apiFetch<DailyPlan>("/plans/today"),
  });

  const tasks = useMemo(() => (Array.isArray(rawTasks) ? rawTasks : []), [rawTasks]);
  const calEvents = useMemo(() => (Array.isArray(rawCalEvents) ? rawCalEvents : []), [rawCalEvents]);
  const upcomingSpecials = useMemo(
    () => (Array.isArray(rawUpcomingSpecials) ? rawUpcomingSpecials : []),
    [rawUpcomingSpecials]
  );
  const reminders = useMemo(() => (Array.isArray(rawReminders) ? rawReminders : []), [rawReminders]);

  const invalidateTasksAndPlan = () => {
    void qc.invalidateQueries({ queryKey: ["tasks"] });
    void qc.invalidateQueries({ queryKey: ["today-plan"] });
  };

  const quickAddMutation = useMutation({
    mutationFn: (payload: { title: string; priority: "High" | "Medium" | "Critical" }) =>
      apiFetch<Task>("/tasks", {
        method: "POST",
        body: JSON.stringify({
          title: payload.title,
          priority: payload.priority,
          estimated_duration_minutes: 45,
        }),
      }),
    onSuccess: () => {
      setQuickTitle("");
      invalidateTasksAndPlan();
    },
  });

  const completeTaskMutation = useMutation({
    mutationFn: (taskId: string) =>
      apiFetch<Task>(`/tasks/${taskId}/complete`, { method: "POST", body: JSON.stringify({}) }),
    onSuccess: invalidateTasksAndPlan,
  });

  const updateTaskMutation = useMutation({
    mutationFn: ({
      taskId,
      body,
    }: {
      taskId: string;
      body: { status?: string; deadline?: string };
    }) =>
      apiFetch<Task>(`/tasks/${taskId}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      setOpenMenuTaskId(null);
      invalidateTasksAndPlan();
    },
  });

  const updateReminderMutation = useMutation({
    mutationFn: ({
      reminderId,
      body,
    }: {
      reminderId: string;
      body: { status?: string; reminder_time?: string };
    }) =>
      apiFetch<Reminder>(`/reminders/${reminderId}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["reminders"] }),
  });

  const regeneratePlanMutation = useMutation({
    mutationFn: () => apiFetch<DailyPlan>("/plans/generate-daily", { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["today-plan"] }),
  });

  const tz = user?.timezone || "Asia/Colombo";
  const firstName = user?.full_name?.trim().split(" ")[0] || "there";
  const initials = (user?.full_name?.trim()[0] || "U").toUpperCase();
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const greeting = getGreetingPrefix(now.getHours());
  const todayShortLabel = now.toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const completedTasks = useMemo(
    () => tasks.filter((t) => t.status === "Completed"),
    [tasks]
  );
  const skippedTasks = useMemo(
    () => tasks.filter((t) => t.status === "Cancelled"),
    [tasks]
  );
  const activeTasks = useMemo(
    () =>
      tasks
        .filter((t) => !["Completed", "Cancelled"].includes(t.status))
        .sort((a, b) => (b.priority_score || 0) - (a.priority_score || 0)),
    [tasks]
  );
  const urgentTasks = useMemo(
    () =>
      activeTasks.filter(
        (t) => t.priority === "Critical" || t.priority === "High" || t.status === "Overdue"
      ),
    [activeTasks]
  );
  const overdueCount = useMemo(
    () => activeTasks.filter((t) => t.status === "Overdue").length,
    [activeTasks]
  );

  const visibleTasks = useMemo(() => {
    const source =
      tab === "urgent"
        ? urgentTasks
        : tab === "skipped"
          ? skippedTasks
          : tab === "completed"
            ? completedTasks
            : activeTasks;

    const query = (taskSearch || globalSearch).trim().toLowerCase();
    if (!query) return source;
    return source.filter((t) => t.title.toLowerCase().includes(query));
  }, [tab, activeTasks, urgentTasks, skippedTasks, completedTasks, taskSearch, globalSearch]);

  const filteredSpecials = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    const list = q
      ? upcomingSpecials.filter(
          (se) =>
            se.title.toLowerCase().includes(q) ||
            (se.person_name || "").toLowerCase().includes(q)
        )
      : upcomingSpecials;
    return list.slice(0, 5);
  }, [upcomingSpecials, globalSearch]);

  const activeReminders = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return reminders
      .filter((r) => !["completed", "dismissed", "skipped"].includes((r.status || "").toLowerCase()))
      .filter((r) => (!q ? true : r.title.toLowerCase().includes(q)))
      .sort((a, b) => a.reminder_time.localeCompare(b.reminder_time))
      .slice(0, 4);
  }, [reminders, globalSearch]);

  const completionPct = tasks.length
    ? Math.round((completedTasks.length / tasks.length) * 100)
    : 0;
  const ringDashOffset = 100 - completionPct;

  const todayEvents = useMemo(
    () =>
      calEvents
        .filter((ev) => ev.start_time.slice(0, 10) === todayIso)
        .sort((a, b) => a.start_time.localeCompare(b.start_time)),
    [calEvents, todayIso]
  );

  const scheduleBlocks = todayPlan?.generated_schedule || [];
  const totalTodayCount = todayEvents.length + scheduleBlocks.length;
  const nextEventSummary = todayEvents[0]
    ? `Next: ${todayEvents[0].title} (${formatTimeShort(todayEvents[0].start_time, tz)})`
    : scheduleBlocks[0]
      ? `Next: ${scheduleBlocks[0].title} (${formatTimeShort(scheduleBlocks[0].start_time, tz)})`
      : "No blocks scheduled today";

  const handleBlockComplete = (blockKey: string, taskId?: string | null) => {
    setCompletedBlocks((prev) => ({ ...prev, [blockKey]: true }));
    setSkippedBlocks((prev) => ({ ...prev, [blockKey]: false }));
    if (taskId) {
      completeTaskMutation.mutate(taskId);
    }
  };

  const handleBlockSkip = (blockKey: string, taskId?: string | null) => {
    setSkippedBlocks((prev) => ({ ...prev, [blockKey]: true }));
    setCompletedBlocks((prev) => ({ ...prev, [blockKey]: false }));
    if (taskId) {
      updateTaskMutation.mutate({ taskId, body: { status: "Cancelled" } });
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Global Utility Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="search"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Search tasks, events, contacts..."
            className="h-9 w-full rounded-xl border border-border bg-card/85 pl-10 pr-12 text-xs text-foreground placeholder:text-muted-foreground focus:border-violet-500/60 focus:outline-none"
          />
          <span className="pointer-events-none absolute right-2.5 top-2 rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            ⌘ K
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="hidden md:flex items-center gap-1.5 rounded-xl border border-border bg-card/80 px-3 py-1.5 text-xs text-muted-foreground">
            <Mail className="h-3.5 w-3.5 text-sky-400" />
            <span>
              Next Daily Briefing:{" "}
              <strong className="text-foreground">{preferences?.daily_email_time || "06:00"}</strong>
            </span>
          </div>

          <Link
            to="/calendar"
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-card/85 px-3.5 py-1.5 text-xs font-medium text-foreground transition hover:border-violet-500/40"
          >
            <CalendarClock className="h-3.5 w-3.5 text-violet-400" />
            <span>{todayShortLabel}</span>
            <span className="sr-only">Open Calendar</span>
          </Link>

          <Link
            to="/reminders"
            aria-label="Notifications and Reminders"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card/85 text-muted-foreground transition hover:border-violet-500/40 hover:text-foreground"
          >
            <Bell className="h-4 w-4" />
            {activeReminders.length > 0 && (
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-violet-500 ring-2 ring-card" />
            )}
          </Link>

          <Link
            to="/settings"
            title={user?.full_name || "Profile Settings"}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-xs font-bold text-white ring-2 ring-violet-400/35"
          >
            {initials}
          </Link>
        </div>
      </div>

      {/* Atmospheric Twilight Sunset Greeting Header */}
      <section className="relative flex min-h-[128px] items-center overflow-hidden rounded-2xl border border-violet-500/25 bg-[#0e0f1f] px-6 py-6 shadow-xl sm:min-h-[144px]">
        <img
          src={overviewSunriseBanner}
          alt="Twilight mountain sunrise horizon"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[75%_54%]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0d0e1c]/95 via-[#0d0e1c]/55 to-transparent"
        />

        <div className="relative z-10 flex w-full flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {greeting}, <span className="text-violet-400">{firstName}!</span> 👋
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Here are your priorities, deadlines, reminders, and milestones for today.
            </p>
          </div>

          <Link
            to="/assistant"
            className="inline-flex w-fit items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-white/15"
          >
            <Bot className="h-4 w-4 text-sky-300" />
            Ask Chronos AI
          </Link>
        </div>
      </section>

      {/* 4 Executive KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Highlighted Violet Focus Card */}
        <div className="flex items-center gap-4 rounded-2xl border border-violet-500/50 bg-gradient-to-br from-violet-950/55 via-[#141428] to-[#111220] p-4 shadow-[0_0_28px_rgba(124,58,237,0.18)]">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-violet-600/35">
            <Zap className="h-5 w-5 fill-white/25" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-2xl font-extrabold leading-none text-white">
                {activeTasks.length}
              </span>
              {overdueCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                  <AlertTriangle className="h-3 w-3" /> {overdueCount} overdue
                </span>
              )}
            </div>
            <p className="mt-1 text-xs font-semibold text-slate-200">Important Focus Tasks</p>
            <p className="text-[11px] text-slate-400">{activeTasks.length} active</p>
          </div>
        </div>

        {/* Card 2: Circular Completion Ring */}
        <div className="flex items-center gap-4 rounded-2xl border border-border bg-card/85 p-4 shadow-sm">
          <svg viewBox="0 0 36 36" className="h-12 w-12 shrink-0 -rotate-90">
            <circle
              cx="18"
              cy="18"
              r="14"
              fill="none"
              stroke="rgba(148,163,184,0.18)"
              strokeWidth="4"
            />
            <circle
              cx="18"
              cy="18"
              r="14"
              fill="none"
              stroke="url(#overviewRingGrad)"
              strokeWidth="4"
              strokeDasharray="88"
              strokeDashoffset={(ringDashOffset / 100) * 88}
              strokeLinecap="round"
            />
            <defs>
              <linearGradient id="overviewRingGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#8b5cf6" />
              </linearGradient>
            </defs>
          </svg>
          <div className="min-w-0">
            <span className="text-2xl font-extrabold leading-none text-foreground">
              {completionPct}%
            </span>
            <p className="mt-1 text-xs font-semibold text-foreground">Completion Rate</p>
            <p className="truncate text-[11px] text-muted-foreground">
              {completedTasks.length} / {tasks.length || 0} completed
            </p>
          </div>
        </div>

        {/* Card 3: Today's Events */}
        <div className="flex items-center gap-4 rounded-2xl border border-border bg-card/85 p-4 shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-sky-500/30 bg-sky-500/15 text-sky-400">
            <CalendarIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <span className="text-2xl font-extrabold leading-none text-foreground">
              {totalTodayCount}
            </span>
            <p className="mt-1 text-xs font-semibold text-foreground">Today&apos;s Events</p>
            <p className="truncate text-[11px] text-muted-foreground">{nextEventSummary}</p>
          </div>
        </div>

        {/* Card 4: Upcoming Special Dates */}
        <div className="flex items-center gap-4 rounded-2xl border border-border bg-card/85 p-4 shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-pink-500/30 bg-pink-500/15 text-pink-400">
            <Gift className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <span className="text-2xl font-extrabold leading-none text-foreground">
              {upcomingSpecials.length}
            </span>
            <p className="mt-1 text-xs font-semibold text-foreground">Upcoming Special Dates</p>
            <p className="truncate text-[11px] text-muted-foreground">
              {upcomingSpecials[0]
                ? `${upcomingSpecials[0].title} (${
                    upcomingSpecials[0].days_remaining === 0
                      ? "today"
                      : `in ${upcomingSpecials[0].days_remaining} days`
                  })`
                : "All clear for 60 days"}
            </p>
          </div>
        </div>
      </div>

      {/* Main 2-Column 4-Panel Symmetry Grid */}
      <div className="grid gap-5 xl:grid-cols-[1.22fr_0.95fr]">
        {/* LEFT COLUMN */}
        <div className="space-y-5 min-w-0">
          {/* Card 1: Priority Tasks & Action Queue */}
          <section className="rounded-2xl border border-border bg-card/85 p-5 shadow-lg space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-500/35 bg-violet-500/15 text-violet-300">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-foreground">
                    Priority Tasks &amp; Action Queue
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Mark tasks completed, skip items, or defer deadlines by a day.
                  </p>
                </div>
              </div>
              <Link
                to="/tasks"
                className="shrink-0 text-xs font-semibold text-violet-400 hover:text-violet-300"
              >
                Manage All →
              </Link>
            </div>

            {/* Filter Pills + Inline Search */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-muted/50 p-1">
                {(
                  [
                    { key: "active", label: `Active (${activeTasks.length})` },
                    { key: "urgent", label: `Urgent (${urgentTasks.length})` },
                    { key: "skipped", label: `Skipped (${skippedTasks.length})` },
                    { key: "completed", label: `Done (${completedTasks.length})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    className={cn(
                      "cursor-pointer rounded-lg px-3 py-1 text-xs font-semibold transition",
                      tab === item.key
                        ? "bg-gradient-to-r from-indigo-500 to-violet-600 text-white shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-48">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  type="search"
                  placeholder="Search tasks..."
                  value={taskSearch}
                  onChange={(e) => setTaskSearch(e.target.value)}
                  className="h-8 w-full rounded-xl border border-border bg-background/70 pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-violet-500/60 focus:outline-none"
                />
              </div>
            </div>

            {/* Quick Add Row */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (quickTitle.trim()) {
                  quickAddMutation.mutate({ title: quickTitle.trim(), priority: quickPriority });
                }
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <div className="relative flex-1 min-w-[200px]">
                <Plus className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Quick-add an important task..."
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  className="h-9 w-full rounded-xl border border-border bg-background/75 pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-violet-500/60 focus:outline-none"
                />
              </div>
              <select
                aria-label="Quick task priority"
                value={quickPriority}
                onChange={(e) =>
                  setQuickPriority(e.target.value as "High" | "Medium" | "Critical")
                }
                className="h-9 rounded-xl border border-border bg-background/80 px-2.5 text-xs text-foreground"
              >
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
              </select>
              <button
                type="submit"
                disabled={!quickTitle.trim() || quickAddMutation.isPending}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-4 text-xs font-semibold text-white shadow-md shadow-violet-600/25 transition hover:brightness-110 disabled:opacity-55"
              >
                <Plus className="h-3.5 w-3.5" /> Add Task
              </button>
            </form>

            {/* Task Rows */}
            <div className="space-y-2.5">
              {visibleTasks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                  No tasks in this view. Add a priority task above or ask Chronos AI.
                </div>
              ) : (
                visibleTasks.slice(0, 6).map((task) => {
                  const isDone = task.status === "Completed";
                  const isSkipped = task.status === "Cancelled";
                  const busy = completeTaskMutation.isPending || updateTaskMutation.isPending;

                  return (
                    <div
                      key={task.id}
                      className="relative flex flex-col gap-3 rounded-xl border border-border/80 bg-background/60 px-4 py-3 transition hover:border-violet-500/45 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <button
                          type="button"
                          disabled={busy || isDone}
                          onClick={() => completeTaskMutation.mutate(task.id)}
                          aria-label={`Quick check ${task.title}`}
                          className={cn(
                            "mt-0.5 flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded border transition",
                            isDone
                              ? "border-emerald-500 bg-emerald-500 text-white"
                              : "border-muted-foreground/50 hover:border-violet-400"
                          )}
                        >
                          {isDone && <Check className="h-3 w-3" />}
                        </button>

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={cn(
                                "text-sm font-semibold text-foreground",
                                (isDone || isSkipped) && "line-through text-muted-foreground"
                              )}
                            >
                              {task.title}
                            </span>
                            <span
                              className={cn(
                                "rounded-md px-2 py-0.5 text-[10px] font-semibold",
                                task.priority === "Critical"
                                  ? "bg-rose-500/20 text-rose-300"
                                  : task.priority === "High"
                                    ? "bg-amber-500/25 text-amber-300"
                                    : "bg-sky-500/20 text-sky-300"
                              )}
                            >
                              {task.priority}
                            </span>
                            {isSkipped && (
                              <span className="rounded-md bg-slate-500/25 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                                Skipped
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                            <span>{task.category?.name || "General"}</span>
                            <span className="flex items-center gap-1">
                              <CalendarIcon className="h-3 w-3" />
                              {task.deadline
                                ? `Due ${formatDateShort(task.deadline, tz)}`
                                : `${task.estimated_duration_minutes}m`}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Clean Action Buttons Matching Screenshot */}
                      <div className="flex shrink-0 items-center gap-2">
                        {!isDone && !isSkipped ? (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Complete ${task.title}`}
                              onClick={() => completeTaskMutation.mutate(task.id)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-500/45 bg-emerald-600/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-600/30 disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" /> Complete
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Skip ${task.title}`}
                              onClick={() =>
                                updateTaskMutation.mutate({
                                  taskId: task.id,
                                  body: { status: "Cancelled" },
                                })
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-muted/60 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-muted hover:text-white disabled:opacity-50"
                            >
                              <SkipForward className="h-3.5 w-3.5" /> Skip
                            </button>
                            <div className="relative">
                              <button
                                type="button"
                                aria-label={`More actions for ${task.title}`}
                                onClick={() =>
                                  setOpenMenuTaskId((cur) => (cur === task.id ? null : task.id))
                                }
                                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </button>
                              {openMenuTaskId === task.id && (
                                <div className="absolute right-0 top-8 z-20 w-40 rounded-xl border border-border bg-[#121324] p-1 shadow-xl">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      updateTaskMutation.mutate({
                                        taskId: task.id,
                                        body: { deadline: addOneDayIso(task.deadline) },
                                      })
                                    }
                                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-sky-300 hover:bg-white/10"
                                  >
                                    <FastForward className="h-3.5 w-3.5" /> Defer +1 Day
                                  </button>
                                </div>
                              )}
                            </div>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            aria-label={`Restore ${task.title}`}
                            onClick={() =>
                              updateTaskMutation.mutate({
                                taskId: task.id,
                                body: { status: "Pending" },
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-muted/60 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-muted disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> Restore
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Card 2: Today's Important Blocks */}
          <section className="rounded-2xl border border-border bg-card/85 p-5 shadow-lg space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-500/35 bg-violet-500/15 text-violet-300">
                  <CalendarIcon className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-foreground">
                    Today&apos;s Important Blocks
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Quickly check off or skip planned sessions from your daily timetable.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={regeneratePlanMutation.isPending}
                  onClick={() => regeneratePlanMutation.mutate()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-background/70 px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-muted disabled:opacity-55"
                >
                  <RefreshCw
                    className={cn("h-3.5 w-3.5", regeneratePlanMutation.isPending && "animate-spin")}
                  />
                  {regeneratePlanMutation.isPending ? "Replanning..." : "Replan Day"}
                </button>
                <Link
                  to="/schedule"
                  className="text-xs font-semibold text-violet-400 hover:text-violet-300"
                >
                  Full Schedule →
                </Link>
              </div>
            </div>

            {scheduleBlocks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
                No timetable blocks generated for today yet. Click <strong>Replan Day</strong> or
                ask Chronos AI to plan today&apos;s sessions.
              </div>
            ) : (
              <div className="space-y-2">
                {scheduleBlocks.slice(0, 6).map((block, idx) => {
                  const key = `${block.start_time}-${idx}`;
                  const isDone = Boolean(completedBlocks[key]);
                  const isSkipped = Boolean(skippedBlocks[key]);
                  const { bar, icon: BlockIcon } = getBlockAccent(block.title, idx);

                  return (
                    <div
                      key={key}
                      className={cn(
                        "flex items-center justify-between gap-3 rounded-xl border border-border/75 bg-background/60 px-3.5 py-2.5 transition hover:border-violet-500/35",
                        (isDone || isSkipped) && "opacity-75"
                      )}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="w-28 shrink-0 font-mono text-[11px] text-muted-foreground sm:w-32">
                          {formatTimeShort(block.start_time, tz)} –{" "}
                          {formatTimeShort(block.end_time, tz)}
                        </span>
                        <span className={cn("h-6 w-1 shrink-0 rounded-full", bar)} />
                        <BlockIcon className="h-4 w-4 shrink-0 text-slate-300" />
                        <span
                          className={cn(
                            "truncate text-xs font-semibold text-foreground sm:text-sm",
                            (isDone || isSkipped) && "line-through text-muted-foreground"
                          )}
                        >
                          {block.title}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleBlockSkip(key, block.task_id)}
                          aria-label={`Skip block ${block.title}`}
                          className={cn(
                            "cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-medium transition",
                            isSkipped
                              ? "border-amber-500/45 bg-amber-500/20 text-amber-200"
                              : "border-transparent text-muted-foreground hover:border-border hover:bg-muted hover:text-foreground"
                          )}
                        >
                          {isSkipped ? "Skipped" : "Skip"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBlockComplete(key, block.task_id)}
                          aria-label={`Mark done ${block.title}`}
                          className={cn(
                            "flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border transition",
                            isDone
                              ? "border-emerald-500 bg-emerald-500 text-white"
                              : "border-border bg-transparent text-transparent hover:border-emerald-400"
                          )}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN */}
        <div className="space-y-5">
          {/* Card 3: Important Special Dates */}
          <section className="rounded-2xl border border-border bg-card/85 p-5 shadow-lg space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-pink-500/35 bg-pink-500/15 text-pink-300">
                  <Cake className="h-4 w-4" />
                </span>
                <h2 className="text-base font-bold text-foreground">Important Special Dates</h2>
              </div>
              <Link
                to="/special-dates"
                className="text-xs font-semibold text-violet-400 hover:text-violet-300"
              >
                View All →
              </Link>
            </div>

            {filteredSpecials.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                No birthdays or anniversaries in the next 60 days.
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredSpecials.map((se) => {
                  const { icon: SpecIcon, badgeCls } = getSpecialDateAppearance(se);
                  return (
                    <div
                      key={se.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-border/75 bg-background/60 p-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={cn(
                            "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border",
                            badgeCls
                          )}
                        >
                          <SpecIcon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">{se.title}</p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {se.next_occurrence || se.event_date}
                            {se.person_name ? ` · ${se.person_name}` : ""}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                        {se.days_remaining === 0 ? "Today!" : `${se.days_remaining} days left`}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Card 4: Upcoming Reminders */}
          <section className="rounded-2xl border border-border bg-card/85 p-5 shadow-lg space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-violet-500/35 bg-violet-500/15 text-violet-300">
                  <Bell className="h-4 w-4" />
                </span>
                <h2 className="text-base font-bold text-foreground">Upcoming Reminders</h2>
              </div>
              <Link
                to="/reminders"
                className="text-xs font-semibold text-violet-400 hover:text-violet-300"
              >
                Manage →
              </Link>
            </div>

            {activeReminders.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                All caught up! No pending reminders right now.
              </p>
            ) : (
              <div className="space-y-2.5">
                {activeReminders.map((rem) => (
                  <div
                    key={rem.id}
                    className="flex items-center justify-between gap-2.5 rounded-xl border border-border/75 bg-background/60 p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-500/35 bg-indigo-500/15 text-indigo-300">
                        <CalendarClock className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-foreground sm:text-sm">
                          {rem.title}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatDateShort(rem.reminder_time, tz)} ·{" "}
                          {formatTimeShort(rem.reminder_time, tz)}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Complete reminder ${rem.title}`}
                        onClick={() =>
                          updateReminderMutation.mutate({
                            reminderId: rem.id,
                            body: { status: "completed" },
                          })
                        }
                        className="cursor-pointer rounded-lg border border-emerald-500/40 bg-emerald-600/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-600/30"
                      >
                        Done
                      </button>
                      <button
                        type="button"
                        aria-label={`Skip reminder ${rem.title}`}
                        onClick={() =>
                          updateReminderMutation.mutate({
                            reminderId: rem.id,
                            body: { status: "dismissed" },
                          })
                        }
                        className="cursor-pointer rounded-lg border border-border bg-muted/60 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:bg-muted hover:text-white"
                      >
                        Skip
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
