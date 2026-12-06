import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Brain,
  Cake,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  Coffee,
  Dumbbell,
  GraduationCap,
  Heart,
  Layers,
  MessageSquare,
  RefreshCw,
  Sparkles,
  SquareCheckBig,
  Sun,
  Target,
  Users,
  Utensils,
  Zap,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { cn, formatMinutes, formatTimeShort } from "@/lib/utils";
import { apiFetch } from "@/services/api";
import type { CalendarEvent, DailyPlan, Goal, ScheduleBlock, SpecialEvent, Task } from "@/types";

type ScheduleTab = "Day" | "Week" | "Month";
type TaskSummaryScope = "Today" | "This Week";

const WEEKDAYS_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(d: Date, delta: number): Date {
  const next = new Date(d);
  next.setDate(d.getDate() + delta);
  return next;
}

function buildMiniMonthCells(monthDate: Date): Array<{ date: Date; inMonth: boolean }> {
  const first = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const start = addDays(first, -offset);
  const cells: Array<{ date: Date; inMonth: boolean }> = [];
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i);
    cells.push({ date: d, inMonth: d.getMonth() === monthDate.getMonth() });
  }
  return cells;
}

function getBlockVisuals(block: ScheduleBlock) {
  const lower = `${block.title} ${block.category || ""} ${block.block_type}`.toLowerCase();
  if (/morning|routine|wake|stretch|walk/.test(lower)) {
    return {
      icon: Zap,
      dot: "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]",
      iconCls: "bg-emerald-500/20 text-emerald-300",
      cardCls: "border-emerald-500/30 bg-gradient-to-r from-emerald-950/55 via-[#121c22] to-[#131526]",
    };
  }
  if (/breakfast|lunch|dinner|meal|coffee|break|rest/.test(lower) || block.block_type === "meal" || block.block_type === "break") {
    return {
      icon: Utensils,
      dot: "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.7)]",
      iconCls: "bg-amber-500/20 text-amber-300",
      cardCls: "border-amber-500/30 bg-gradient-to-r from-[#2c1b10]/85 via-[#1c1619] to-[#131526]",
    };
  }
  if (/gym|workout|fitness|exercise|run/.test(lower)) {
    return {
      icon: Dumbbell,
      dot: "bg-pink-400 shadow-[0_0_8px_rgba(244,114,182,0.7)]",
      iconCls: "bg-pink-500/20 text-pink-300",
      cardCls: "border-pink-500/30 bg-gradient-to-r from-[#2c1328]/85 via-[#1c1426] to-[#131526]",
    };
  }
  if (/speak|english|practice|voice/.test(lower)) {
    return {
      icon: MessageSquare,
      dot: "bg-fuchsia-400 shadow-[0_0_8px_rgba(232,121,249,0.7)]",
      iconCls: "bg-fuchsia-500/20 text-fuchsia-300",
      cardCls: "border-fuchsia-500/30 bg-gradient-to-r from-[#251335]/85 via-[#181529] to-[#131526]",
    };
  }
  if (/team|meeting|sync|call/.test(lower)) {
    return {
      icon: Users,
      dot: "bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.7)]",
      iconCls: "bg-sky-500/20 text-sky-300",
      cardCls: "border-sky-500/30 bg-gradient-to-r from-[#11243f]/85 via-[#131c30] to-[#131526]",
    };
  }
  if (/project|code|dev|ai|cs50|github/.test(lower)) {
    return {
      icon: Code2,
      dot: "bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.7)]",
      iconCls: "bg-cyan-500/20 text-cyan-300",
      cardCls: "border-cyan-500/30 bg-gradient-to-r from-[#10243d]/85 via-[#131a2f] to-[#131526]",
    };
  }
  if (/study|ml|machine|course|vision|lecture|book/.test(lower)) {
    return {
      icon: /course|book|vision/.test(lower) ? BookOpen : GraduationCap,
      dot: "bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.7)]",
      iconCls: "bg-indigo-500/20 text-indigo-300",
      cardCls: "border-indigo-500/30 bg-gradient-to-r from-[#161a3f]/85 via-[#15182e] to-[#131526]",
    };
  }
  return {
    icon: SquareCheckBig,
    dot: "bg-violet-400 shadow-[0_0_8px_rgba(167,139,250,0.7)]",
    iconCls: "bg-violet-500/20 text-violet-300",
    cardCls: "border-violet-500/25 bg-gradient-to-r from-[#1b1735]/85 via-[#16162b] to-[#131526]",
  };
}

export function SchedulePage() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [miniMonth, setMiniMonth] = useState<Date>(() => new Date());
  const [viewTab, setViewTab] = useState<ScheduleTab>("Day");
  const [summaryScope, setSummaryScope] = useState<TaskSummaryScope>("Today");
  const [doneBlocks, setDoneBlocks] = useState<Record<string, boolean>>({});

  const tz = user?.timezone || "Asia/Colombo";
  const todayKey = toDateKey(new Date());
  const selectedKey = toDateKey(selectedDate);

  const { data: todayPlan, isLoading: loadingToday } = useQuery({
    queryKey: ["today-plan"],
    queryFn: () => apiFetch<DailyPlan>("/plans/today"),
  });

  const { data: selectedPlan, isLoading: loadingSelected } = useQuery({
    queryKey: ["plan-by-date", selectedKey],
    queryFn: () => apiFetch<DailyPlan>(`/plans/${selectedKey}`).catch(() => null),
    enabled: selectedKey !== todayKey,
  });

  const { data: rawTasks } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiFetch<Task[]>("/tasks"),
  });

  const { data: rawGoals } = useQuery({
    queryKey: ["goals"],
    queryFn: () => apiFetch<Goal[]>("/goals"),
  });

  const { data: rawCalEvents } = useQuery({
    queryKey: ["calendar-events"],
    queryFn: () => apiFetch<CalendarEvent[]>("/calendar/events"),
  });

  const { data: rawSpecialEvents } = useQuery({
    queryKey: ["special-events"],
    queryFn: () => apiFetch<SpecialEvent[]>("/special-events"),
  });

  const tasks = useMemo(() => (Array.isArray(rawTasks) ? rawTasks : []), [rawTasks]);
  const goals = useMemo(() => (Array.isArray(rawGoals) ? rawGoals : []), [rawGoals]);
  const calEvents = useMemo(() => (Array.isArray(rawCalEvents) ? rawCalEvents : []), [rawCalEvents]);
  const specialEvents = useMemo(
    () => (Array.isArray(rawSpecialEvents) ? rawSpecialEvents : []),
    [rawSpecialEvents]
  );

  const activePlan: DailyPlan | null = useMemo(() => {
    if (selectedKey === todayKey) return todayPlan || null;
    if (selectedPlan) return selectedPlan;
    if (todayPlan && todayPlan.plan_date === selectedKey) return todayPlan;
    return null;
  }, [selectedKey, todayKey, todayPlan, selectedPlan]);

  const invalidatePlans = () => {
    void qc.invalidateQueries({ queryKey: ["today-plan"] });
    void qc.invalidateQueries({ queryKey: ["plan-by-date", selectedKey] });
    void qc.invalidateQueries({ queryKey: ["tasks"] });
  };

  const generateMutation = useMutation({
    mutationFn: () =>
      apiFetch<DailyPlan>(`/plans/generate-daily?target_date=${selectedKey}`, { method: "POST" }),
    onSuccess: invalidatePlans,
  });

  const rescheduleMutation = useMutation({
    mutationFn: () => apiFetch<DailyPlan>("/plans/reschedule", { method: "POST" }),
    onSuccess: invalidatePlans,
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => apiFetch<DailyPlan>(`/plans/${id}/approve`, { method: "POST" }),
    onSuccess: invalidatePlans,
  });

  const completeTaskMutation = useMutation({
    mutationFn: (taskId: string) =>
      apiFetch<Task>(`/tasks/${taskId}/complete`, { method: "POST", body: JSON.stringify({}) }),
    onSuccess: invalidatePlans,
  });

  const blocks = activePlan?.generated_schedule || [];

  // Telemetry metrics derived from schedule blocks
  const scheduleStats = useMemo(() => {
    let totalMins = 0;
    let breakMins = 0;
    let taskBlocks = 0;
    let eventBlocks = 0;
    let breakBlocks = 0;

    for (const b of blocks) {
      const dur = Number(b.duration_minutes || 0);
      totalMins += dur;
      if (b.block_type === "break" || b.block_type === "meal" || b.block_type === "buffer") {
        breakMins += dur;
        breakBlocks += 1;
      } else if (b.block_type === "calendar_event") {
        eventBlocks += 1;
      } else {
        taskBlocks += 1;
      }
    }

    // Conflict detection across sorted blocks
    const sorted = [...blocks].sort((a, b) => a.start_time.localeCompare(b.start_time));
    let conflicts = 0;
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].start_time < sorted[i - 1].end_time) conflicts += 1;
    }

    const focusMins = Math.max(0, totalMins - breakMins);
    const focusRatio = totalMins > 0 ? Math.round((focusMins / totalMins) * 100) : 100;
    const breakRatio = Math.max(0, 100 - focusRatio);

    return {
      totalMins,
      focusMins,
      breakMins,
      conflicts,
      taskBlocks,
      eventBlocks,
      breakBlocks,
      focusRatio,
      breakRatio,
    };
  }, [blocks]);

  // Task Summary Donut counts (Today vs This Week)
  const taskSummary = useMemo(() => {
    const scopeList =
      summaryScope === "Today"
        ? tasks.filter(
            (t) =>
              (t.deadline && t.deadline.slice(0, 10) === selectedKey) ||
              (t.scheduled_start && t.scheduled_start.slice(0, 10) === selectedKey) ||
              t.created_at.slice(0, 10) === selectedKey
          )
        : tasks;
    const list = scopeList.length > 0 ? scopeList : tasks;
    const completed = list.filter((t) => t.status === "Completed").length;
    const inProgress = list.filter((t) => t.status === "In Progress" || t.status === "Scheduled").length;
    const pending = list.filter((t) => t.status === "Pending" || t.status === "Overdue").length;
    const total = Math.max(0, completed + inProgress + pending);
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { completed, inProgress, pending, total, pct };
  }, [tasks, summaryScope, selectedKey]);

  const upcomingFeed = useMemo(() => {
    const merged: Array<{
      id: string;
      title: string;
      subtitle: string;
      kind: "event" | "special";
      dateKey: string;
    }> = [];

    for (const ev of calEvents) {
      const d = ev.start_time.slice(0, 10);
      if (d < todayKey) continue;
      const dateStr = new Date(`${d}T12:00:00`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      merged.push({
        id: `ev-${ev.id}`,
        title: ev.title,
        subtitle: ev.all_day ? `${dateStr} · All day` : `${dateStr} · ${formatTimeShort(ev.start_time, tz)}`,
        kind: "event",
        dateKey: d,
      });
    }

    for (const se of specialEvents) {
      if (!se.next_occurrence || se.next_occurrence < todayKey) continue;
      const dateStr = new Date(`${se.next_occurrence}T12:00:00`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      merged.push({
        id: `sp-${se.id}`,
        title: se.title,
        subtitle: `${dateStr} · All day`,
        kind: "special",
        dateKey: se.next_occurrence,
      });
    }

    return merged.sort((a, b) => a.dateKey.localeCompare(b.dateKey)).slice(0, 3);
  }, [calEvents, specialEvents, todayKey, tz]);

  const miniMonthCells = useMemo(() => buildMiniMonthCells(miniMonth), [miniMonth]);
  const selectedDayLabel = selectedDate.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const isLoading = loadingToday || (selectedKey !== todayKey && loadingSelected);

  return (
    <div className="space-y-5">
      {/* Top Page Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-500/35 bg-violet-500/15 text-violet-300">
            <CalendarIcon className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">My Schedule</h1>
            <p className="text-sm text-muted-foreground">
              A conflict-validated daily timeline with smart plans, breaks, and buffers
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => rescheduleMutation.mutate()}
            disabled={rescheduleMutation.isPending}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-card/85 px-3.5 py-2 text-xs font-semibold text-foreground transition hover:border-violet-500/40 hover:bg-muted disabled:opacity-60"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", rescheduleMutation.isPending && "animate-spin")} />
            <span>Reschedule Overdue</span>
          </button>

          <button
            type="button"
            onClick={() => generateMutation.mutate()}
            disabled={generateMutation.isPending}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-card/85 px-3.5 py-2 text-xs font-semibold text-foreground transition hover:border-violet-500/40 hover:bg-muted disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5 text-violet-400" />
            <span>{generateMutation.isPending ? "Generating..." : "Regenerate Plan"}</span>
          </button>

          {activePlan && (
            <button
              type="button"
              onClick={() => {
                if (activePlan.status !== "approved") approveMutation.mutate(activePlan.id);
              }}
              disabled={approveMutation.isPending || activePlan.status === "approved"}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-lg transition",
                activePlan.status === "approved"
                  ? "bg-emerald-600/85 shadow-emerald-600/20 cursor-default"
                  : "bg-gradient-to-r from-indigo-500 via-violet-600 to-purple-600 shadow-violet-600/30 hover:brightness-110"
              )}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{activePlan.status === "approved" ? "Schedule Approved" : "Approve Schedule"}</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 Schedule Telemetry Cards + Subtle Flowing Neon Wave */}
      <div className="relative overflow-hidden rounded-2xl">
        <svg
          aria-hidden="true"
          viewBox="0 0 900 110"
          preserveAspectRatio="none"
          className="pointer-events-none absolute right-0 top-0 h-full w-2/3 opacity-35"
        >
          <path
            d="M0,75 C220,25 390,95 620,45 C750,20 840,50 900,32"
            fill="none"
            stroke="#8b5cf6"
            strokeWidth="2.5"
          />
          <path
            d="M80,92 C290,45 480,105 700,58 C800,38 860,65 900,50"
            fill="none"
            stroke="#38bdf8"
            strokeOpacity="0.45"
            strokeWidth="1.5"
          />
        </svg>

        <div className="relative z-10 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center gap-3.5 rounded-2xl border border-border bg-card/90 p-4 shadow-sm">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/35">
              <Clock className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xl font-extrabold leading-none text-foreground">
                {formatMinutes(scheduleStats.totalMins)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Total Scheduled</p>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-2xl border border-border bg-card/90 p-4 shadow-sm">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-500/20 text-violet-300 ring-1 ring-violet-500/35">
              <Target className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xl font-extrabold leading-none text-foreground">
                {formatMinutes(scheduleStats.focusMins)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Focused Work</p>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-2xl border border-border bg-card/90 p-4 shadow-sm">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-purple-500/20 text-purple-300 ring-1 ring-purple-500/35">
              <Coffee className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xl font-extrabold leading-none text-foreground">
                {formatMinutes(scheduleStats.breakMins)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Breaks &amp; Meals</p>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-2xl border border-border bg-card/90 p-4 shadow-sm">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-fuchsia-500/20 text-fuchsia-300 ring-1 ring-fuchsia-500/35">
              <Zap className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xl font-extrabold leading-none text-foreground">
                {scheduleStats.conflicts}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Conflicts</p>
            </div>
          </div>
        </div>
      </div>

      {/* 3-Column Schedule Cockpit */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[240px_1fr_290px] items-start">
        {/* LEFT RAIL: Mini Date Calendar + Day Breakdown + Today's Goals */}
        <aside className="space-y-4">
          {/* Mini Month Calendar */}
          <div className="rounded-2xl border border-border bg-card/85 p-3.5 shadow-lg">
            <div className="mb-2.5 flex items-center justify-between">
              <button
                type="button"
                aria-label="Previous schedule month"
                onClick={() => setMiniMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))}
                className="cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="text-xs font-semibold text-foreground">
                {miniMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
              </span>
              <button
                type="button"
                aria-label="Next schedule month"
                onClick={() => setMiniMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))}
                className="cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-7 text-center text-[10px] font-medium text-muted-foreground">
              {WEEKDAYS_SHORT.map((d) => (
                <div key={d} className="py-0.5">
                  {d}
                </div>
              ))}
            </div>

            <div className="mt-0.5 grid grid-cols-7 gap-y-0.5 text-center">
              {miniMonthCells.map(({ date, inMonth }) => {
                const k = toDateKey(date);
                const isSel = k === selectedKey;
                const isTod = k === todayKey;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSelectedDate(date)}
                    className="flex cursor-pointer items-center justify-center py-0.5"
                  >
                    <span
                      className={cn(
                        "flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-medium transition",
                        isSel
                          ? "bg-gradient-to-br from-indigo-500 to-violet-600 font-bold text-white shadow-xs"
                          : isTod
                            ? "ring-1 ring-violet-400 text-violet-300"
                            : inMonth
                              ? "text-foreground hover:bg-muted"
                              : "text-muted-foreground/35"
                      )}
                    >
                      {date.getDate()}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Day Composition Card */}
          <div className="rounded-2xl border border-border bg-card/85 p-4 shadow-lg space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <Sun className="h-4 w-4 text-amber-400" />
              <span className="truncate">
                {selectedKey === todayKey ? "Today" : "Selected"} · {selectedDayLabel}
              </span>
            </div>
            <div className="space-y-2 text-xs text-muted-foreground">
              <div className="flex items-center gap-2.5">
                <SquareCheckBig className="h-3.5 w-3.5 text-violet-400" />
                <span>{scheduleStats.taskBlocks} Tasks</span>
              </div>
              <div className="flex items-center gap-2.5">
                <CalendarIcon className="h-3.5 w-3.5 text-sky-400" />
                <span>{scheduleStats.eventBlocks} Events</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Coffee className="h-3.5 w-3.5 text-amber-400" />
                <span>{scheduleStats.breakBlocks} Breaks</span>
              </div>
            </div>
          </div>

          {/* Today's Goals */}
          <div className="rounded-2xl border border-border bg-card/85 p-4 shadow-lg space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-fuchsia-400" />
                <h2 className="text-xs font-bold text-foreground">Today&apos;s Goals</h2>
              </div>
              <Link to="/goals" className="text-[11px] font-medium text-violet-400 hover:underline">
                View All
              </Link>
            </div>

            {goals.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">
                No goals added yet.{" "}
                <Link to="/goals" className="text-violet-400 hover:underline">
                  Add a goal →
                </Link>
              </p>
            ) : (
              <div className="space-y-3">
                {goals.slice(0, 3).map((g) => {
                  const pct = Math.max(0, Math.min(100, Math.round(g.progress || 0)));
                  return (
                    <div key={g.id} className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border border-border bg-background/60">
                          {pct >= 100 && <Check className="h-2.5 w-2.5 text-emerald-400" />}
                        </span>
                        <span className="truncate text-xs font-medium text-foreground">{g.title}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-fuchsia-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-semibold text-muted-foreground">
                          {pct}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* CENTER PANEL: Connected Timeline */}
        <section className="rounded-2xl border border-border bg-card/85 p-4 sm:p-5 shadow-xl min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 border border-violet-500/30">
                <CalendarIcon className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-bold text-foreground">
                  Timeline for {activePlan?.plan_date || selectedKey}
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  Total scheduled time: {formatMinutes(scheduleStats.totalMins)} · Focused time:{" "}
                  {formatMinutes(scheduleStats.focusMins)}
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-muted/60 p-1">
              {(["Day", "Week", "Month"] as ScheduleTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setViewTab(tab)}
                  className={cn(
                    "cursor-pointer rounded-lg px-3 py-1 text-xs font-semibold transition",
                    viewTab === tab
                      ? "bg-gradient-to-r from-indigo-500 to-violet-600 text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              Generating optimal schedule...
            </div>
          ) : !activePlan || blocks.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-border p-10 text-center space-y-3">
              <p className="text-sm font-medium text-foreground">
                No validated plan generated for {selectedKey} yet.
              </p>
              <button
                type="button"
                onClick={() => generateMutation.mutate()}
                disabled={generateMutation.isPending}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Generate Plan for {selectedKey}
              </button>
            </div>
          ) : viewTab === "Day" ? (
            <div className="relative mt-4 space-y-2.5">
              {blocks.map((block, idx) => {
                const { icon: BlockIcon, dot, iconCls, cardCls } = getBlockVisuals(block);
                const blockKey = `${block.start_time}-${idx}`;
                const isDone = Boolean(doneBlocks[blockKey]);

                return (
                  <div key={blockKey} className="flex items-stretch gap-3">
                    {/* Left Time Label */}
                    <div className="hidden sm:flex w-32 shrink-0 items-center justify-end pr-1 font-mono text-[11px] text-muted-foreground">
                      {formatTimeShort(block.start_time, tz)} –{" "}
                      {formatTimeShort(block.end_time, tz)}
                    </div>

                    {/* Timeline Vertical Dot & Line Track */}
                    <div className="relative flex w-4 shrink-0 flex-col items-center justify-center">
                      {idx > 0 && <span className="absolute top-0 bottom-1/2 w-[1.5px] bg-violet-500/35" />}
                      {idx < blocks.length - 1 && (
                        <span className="absolute top-1/2 bottom-0 w-[1.5px] bg-violet-500/35" />
                      )}
                      <span className={cn("relative z-10 h-2.5 w-2.5 rounded-full", dot)} />
                    </div>

                    {/* Tinted Block Card */}
                    <div
                      className={cn(
                        "flex flex-1 items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition",
                        cardCls,
                        isDone && "opacity-70"
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                            iconCls
                          )}
                        >
                          <BlockIcon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p
                            className={cn(
                              "truncate text-sm font-semibold text-white",
                              isDone && "line-through text-slate-400"
                            )}
                          >
                            {block.title}
                          </p>
                          <p className="truncate text-[11px] text-slate-400">
                            <span className="sm:hidden font-mono mr-1.5">
                              {formatTimeShort(block.start_time, tz)} ·
                            </span>
                            {block.reason ||
                              `${block.category || block.block_type} · conflict-validated slot`}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="rounded-full border border-white/10 bg-black/25 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200">
                          {formatMinutes(block.duration_minutes)}
                        </span>
                        <button
                          type="button"
                          aria-label={`Mark ${block.title} done`}
                          onClick={() => {
                            setDoneBlocks((prev) => ({ ...prev, [blockKey]: !prev[blockKey] }));
                            if (!isDone && block.task_id) {
                              completeTaskMutation.mutate(block.task_id);
                            }
                          }}
                          className={cn(
                            "flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border transition",
                            isDone
                              ? "border-emerald-500 bg-emerald-500 text-white"
                              : "border-white/20 text-transparent hover:border-emerald-400"
                          )}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {activePlan.unscheduled_tasks.length > 0 && (
                <div className="mt-4 rounded-xl border border-amber-500/35 bg-amber-950/25 p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                    <AlertCircle className="h-4 w-4" />
                    Deferred Tasks (Avoided Overload)
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {activePlan.unscheduled_tasks.map((u) => (
                      <div key={u.id} className="text-xs text-slate-300">
                        <strong className="text-white">{u.title}</strong> — {u.reason}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-4 py-3 text-xs">
                <div className="flex items-center gap-2 text-foreground">
                  <Layers className="h-4 w-4 text-violet-400" />
                  <span>
                    Showing {viewTab.toLowerCase()} overview ({blocks.length} blocks planned on{" "}
                    {activePlan.plan_date}).
                  </span>
                </div>
                <Link to="/calendar" className="font-semibold text-violet-400 hover:underline">
                  Open Full {viewTab} Grid →
                </Link>
              </div>
              {blocks.slice(0, 8).map((b, i) => (
                <div
                  key={`${b.start_time}-${i}`}
                  className="flex items-center justify-between rounded-xl border border-border bg-background/60 px-3.5 py-2.5 text-xs"
                >
                  <span className="font-semibold text-foreground">{b.title}</span>
                  <span className="font-mono text-muted-foreground">
                    {formatTimeShort(b.start_time, tz)} · {formatMinutes(b.duration_minutes)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* RIGHT RAIL: AI Scheduling Insights + Task Summary Ring + Upcoming Events */}
        <aside className="space-y-4">
          {/* AI Scheduling Insights */}
          <div className="rounded-2xl border border-border bg-card/85 p-4 shadow-lg space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-400" />
              <h2 className="text-sm font-bold text-foreground">AI Scheduling Insights</h2>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-violet-500/40 bg-gradient-to-br from-violet-950/60 to-indigo-950/35 p-3">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-500/25 text-violet-300">
                <Brain className="h-4 w-4" />
              </span>
              <p className="text-xs leading-relaxed text-slate-200">
                {activePlan?.ai_recommendations?.[0] ||
                  `Good plan! You have ${formatMinutes(scheduleStats.focusMins)} of focused work with healthy breaks.`}
              </p>
            </div>

            <div className="space-y-2 text-xs text-slate-300">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>
                  {scheduleStats.conflicts === 0
                    ? "No time conflicts detected."
                    : `${scheduleStats.conflicts} overlap(s) need attention.`}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>
                  Balanced focus and break ratio ({scheduleStats.focusRatio}% /{" "}
                  {scheduleStats.breakRatio}%).
                </span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>
                  {activePlan?.ai_recommendations?.[1] || "High-priority tasks scheduled earlier."}
                </span>
              </div>
            </div>
          </div>

          {/* Task Summary Donut Ring */}
          <div className="rounded-2xl border border-border bg-card/85 p-4 shadow-lg space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-sky-400" />
                <h2 className="text-sm font-bold text-foreground">Task Summary</h2>
              </div>

              <div className="inline-flex rounded-lg border border-border bg-muted/60 p-0.5 text-[10px] font-semibold">
                {(["Today", "This Week"] as TaskSummaryScope[]).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setSummaryScope(sc)}
                    className={cn(
                      "cursor-pointer rounded-md px-2 py-0.5 transition",
                      summaryScope === sc
                        ? "bg-violet-600 text-white"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {sc}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-4 pt-1">
              <div className="relative h-24 w-24 shrink-0">
                <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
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
                    stroke="url(#schedTaskGrad)"
                    strokeWidth="4"
                    strokeDasharray="88"
                    strokeDashoffset={((100 - taskSummary.pct) / 100) * 88}
                    strokeLinecap="round"
                  />
                  <defs>
                    <linearGradient id="schedTaskGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#38bdf8" />
                      <stop offset="100%" stopColor="#a855f7" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center leading-tight">
                  <span className="text-xs font-extrabold text-foreground">
                    {taskSummary.completed} / {taskSummary.total}
                  </span>
                  <span className="text-[9px] text-muted-foreground">Completed</span>
                  <span className="text-[9px] font-semibold text-violet-300">
                    ({taskSummary.pct}%)
                  </span>
                </div>
              </div>

              <div className="flex-1 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    Completed
                  </span>
                  <span className="font-bold text-foreground">{taskSummary.completed}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <span className="h-2 w-2 rounded-full bg-sky-400" />
                    In Progress
                  </span>
                  <span className="font-bold text-foreground">{taskSummary.inProgress}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <span className="h-2 w-2 rounded-full bg-slate-400" />
                    Pending
                  </span>
                  <span className="font-bold text-foreground">{taskSummary.pending}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Upcoming Events */}
          <div className="rounded-2xl border border-border bg-card/85 p-4 shadow-lg space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-sky-400" />
                <h2 className="text-sm font-bold text-foreground">Upcoming Events</h2>
              </div>
              <Link to="/calendar" className="text-[11px] font-medium text-violet-400 hover:underline">
                View All →
              </Link>
            </div>

            {upcomingFeed.length === 0 ? (
              <p className="text-xs text-muted-foreground">No upcoming events or special dates.</p>
            ) : (
              <div className="space-y-2">
                {upcomingFeed.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 rounded-xl border border-border/70 bg-background/55 p-2.5"
                  >
                    <span
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                        item.kind === "special"
                          ? "bg-pink-500/20 text-pink-300"
                          : "bg-sky-500/20 text-sky-300"
                      )}
                    >
                      {item.kind === "special" ? (
                        item.title.toLowerCase().includes("anniversary") ? (
                          <Heart className="h-4 w-4" />
                        ) : (
                          <Cake className="h-4 w-4" />
                        )
                      ) : (
                        <Users className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-foreground">{item.title}</p>
                      <p className="truncate text-[11px] text-muted-foreground">{item.subtitle}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
