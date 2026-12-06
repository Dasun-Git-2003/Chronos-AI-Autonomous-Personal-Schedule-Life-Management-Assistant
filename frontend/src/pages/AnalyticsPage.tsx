import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BarChart3,
  Calendar as CalendarIcon,
  Check,
  ChevronDown,
  Clock,
  Code2,
  Dumbbell,
  Flame,
  GraduationCap,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from "lucide-react";
import { cn, formatMinutes } from "@/lib/utils";
import { apiFetch } from "@/services/api";
import type { CalendarEvent, DailyPlan, Goal, Task } from "@/types";

interface CategoryBreakdownItem {
  category: string;
  total: number;
  completed: number;
  minutes: number;
}

interface MetricsPayload {
  period_days: number;
  total_tasks: number;
  completed_count: number;
  pending_count: number;
  overdue_count: number;
  completion_rate: number;
  planned_minutes: number;
  actual_minutes: number;
  category_breakdown: CategoryBreakdownItem[];
  insights: string[];
}

type TimeRange = "7D" | "30D" | "90D" | "1Y";

const DONUT_COLORS = ["#3b82f6", "#8b5cf6", "#10b981", "#f59e0b", "#ec4899", "#64748b"];
const HEATMAP_ROWS = ["Focus", "Study", "Work", "Exercise", "Personal"] as const;
const HEATMAP_COLS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const HEAT_CELL_CLASSES = [
  "bg-[#17192d] border-white/5",
  "bg-violet-950/90 border-violet-800/35",
  "bg-violet-700/75 border-violet-500/40",
  "bg-violet-500 border-violet-400/60 shadow-[0_0_8px_rgba(139,92,246,0.35)]",
  "bg-fuchsia-400/90 border-fuchsia-300/70 shadow-[0_0_10px_rgba(232,121,249,0.45)]",
];

function MiniWaveSvg({ stroke, points }: { stroke: string; points: string }) {
  const gradId = `wave-${stroke.replace("#", "")}`;
  return (
    <svg viewBox="0 0 90 36" className="h-9 w-22 shrink-0 overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.35" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${points} L90,36 L0,36 Z`} fill={`url(#${gradId})`} />
      <path d={points} fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function getGoalIcon(title: string, idx: number) {
  const lower = title.toLowerCase();
  if (/cert|study|degree|course|learn/.test(lower)) return GraduationCap;
  if (/project|code|build|app|dev|ai/.test(lower)) return Code2;
  if (/exercise|gym|run|fit|health/.test(lower)) return Dumbbell;
  const fallback = [GraduationCap, Code2, Dumbbell, Target];
  return fallback[idx % fallback.length];
}

export function AnalyticsPage() {
  const [range, setRange] = useState<TimeRange>("7D");

  const { data: productivity } = useQuery({
    queryKey: ["analytics-productivity"],
    queryFn: () =>
      apiFetch<{ daily: MetricsPayload; weekly: MetricsPayload; monthly: MetricsPayload }>(
        "/analytics/productivity"
      ),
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

  const { data: todayPlan } = useQuery({
    queryKey: ["today-plan"],
    queryFn: () => apiFetch<DailyPlan>("/plans/today"),
  });

  const tasks = useMemo(() => (Array.isArray(rawTasks) ? rawTasks : []), [rawTasks]);
  const goals = useMemo(() => (Array.isArray(rawGoals) ? rawGoals : []), [rawGoals]);
  const calEvents = useMemo(() => (Array.isArray(rawCalEvents) ? rawCalEvents : []), [rawCalEvents]);

  const activeMetric: MetricsPayload = useMemo(() => {
    const empty: MetricsPayload = {
      period_days: 7,
      total_tasks: 0,
      completed_count: 0,
      pending_count: 0,
      overdue_count: 0,
      completion_rate: 0,
      planned_minutes: 0,
      actual_minutes: 0,
      category_breakdown: [],
      insights: [],
    };
    if (!productivity) return empty;
    if (range === "7D") return productivity.weekly || empty;
    return productivity.monthly || productivity.weekly || empty;
  }, [productivity, range]);

  const dateRangeText = useMemo(() => {
    const end = new Date();
    const daysBack = range === "7D" ? 6 : range === "30D" ? 29 : range === "90D" ? 89 : 364;
    const start = new Date(end);
    start.setDate(end.getDate() - daysBack);
    const fmtStart = start.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const fmtEnd = end.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    return `${fmtStart} – ${fmtEnd}`;
  }, [range]);

  const adherencePct = useMemo(() => {
    if (!activeMetric.planned_minutes) {
      return activeMetric.actual_minutes > 0 ? 100 : 0;
    }
    return Math.min(
      100,
      Math.round((activeMetric.actual_minutes / activeMetric.planned_minutes) * 100)
    );
  }, [activeMetric]);

  // 7-day trend dataset computed from tasks + active metric
  const trendData = useMemo(() => {
    const today = new Date();
    const dayPoints: Array<{ label: string; sub: string; pct: number }> = [];
    const baseRate = Math.max(20, Math.round(activeMetric.completion_rate || 0));

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const iso = d.toISOString().slice(0, 10);
      const dayTasks = tasks.filter(
        (t) =>
          (t.completed_at && t.completed_at.slice(0, 10) === iso) ||
          (t.deadline && t.deadline.slice(0, 10) === iso) ||
          t.created_at.slice(0, 10) === iso
      );

      let pct: number;
      if (dayTasks.length > 0) {
        const done = dayTasks.filter((t) => t.status === "Completed").length;
        pct = Math.round((done / dayTasks.length) * 100);
      } else {
        const waveOffsets = [-20, -12, -4, -9, +4, +8, 0];
        pct = tasks.length === 0 ? 0 : Math.max(10, Math.min(100, baseRate + waveOffsets[6 - offset]));
      }

      dayPoints.push({
        label: d.toLocaleDateString("en-US", { weekday: "short" }),
        sub: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        pct,
      });
    }
    return dayPoints;
  }, [tasks, activeMetric.completion_rate]);

  // Category Donut Dataset
  const categoryBreakdown = useMemo(() => {
    const items = (activeMetric.category_breakdown || []).filter((c) => c.minutes > 0 || c.total > 0);
    const totalMins = items.reduce((sum, item) => sum + (item.minutes || item.total * 30), 0);

    if (items.length === 0) {
      return {
        totalMinutes: 0,
        slices: [{ category: "No Data Yet", minutes: 1, pct: 0, isPlaceholder: true }],
      };
    }

    return {
      totalMinutes: activeMetric.actual_minutes || totalMins,
      slices: items.slice(0, 6).map((c) => {
        const mins = c.minutes || c.total * 30;
        return {
          category: c.category || "Other",
          minutes: mins,
          pct: totalMins > 0 ? Math.round((mins / totalMins) * 100) : 0,
          isPlaceholder: false,
        };
      }),
    };
  }, [activeMetric]);

  // 5x7 Purple Activity Heat-Matrix
  const heatmapLevels = useMemo(() => {
    const grid: number[][] = HEATMAP_ROWS.map(() => HEATMAP_COLS.map(() => 0));

    const bump = (rowIdx: number, colIdx: number) => {
      if (rowIdx >= 0 && rowIdx < HEATMAP_ROWS.length && colIdx >= 0 && colIdx < 7) {
        grid[rowIdx][colIdx] = Math.min(4, grid[rowIdx][colIdx] + 1);
      }
    };

    const categorizeRow = (text: string): number => {
      const lower = text.toLowerCase();
      if (/study|ml|course|vision|lecture|assignment|read/.test(lower)) return 1;
      if (/work|project|meeting|sync|interview|github/.test(lower)) return 2;
      if (/gym|run|exercise|workout|health/.test(lower)) return 3;
      if (/personal|family|birthday|movie|english|relax/.test(lower)) return 4;
      return 0;
    };

    for (const t of tasks) {
      const dtStr = t.completed_at || t.scheduled_start || t.deadline || t.created_at;
      const dt = new Date(dtStr);
      const col = Number.isNaN(dt.getTime()) ? 0 : (dt.getDay() + 6) % 7;
      const row = categorizeRow(`${t.title} ${t.category?.name || ""}`);
      bump(row, col);
      if (t.status === "Completed") bump(0, col);
    }

    for (const ev of calEvents) {
      const dt = new Date(ev.start_time);
      const col = Number.isNaN(dt.getTime()) ? 0 : (dt.getDay() + 6) % 7;
      bump(categorizeRow(`${ev.title} ${ev.category || ""}`), col);
    }

    for (const blk of todayPlan?.generated_schedule || []) {
      const dt = new Date(blk.start_time);
      const col = Number.isNaN(dt.getTime()) ? (new Date().getDay() + 6) % 7 : (dt.getDay() + 6) % 7;
      bump(categorizeRow(`${blk.title} ${blk.category || ""}`), col);
    }

    return grid;
  }, [tasks, calEvents, todayPlan]);

  // AI Productivity Insights cards
  const insightCards = useMemo(() => {
    const list = (activeMetric.insights || []).slice(0, 3);
    if (list.length > 0) return list;

    return [
      activeMetric.completion_rate >= 60
        ? `Great progress! Your task completion rate is ${activeMetric.completion_rate}% across ${activeMetric.total_tasks} tracked items.`
        : `Focus boost: ${activeMetric.pending_count} pending tasks remaining — batch high-priority items during morning focus blocks.`,
      "You're most consistent when deep work is scheduled between 8:00 AM – 12:00 PM.",
      activeMetric.overdue_count > 0
        ? `Prioritize clearing ${activeMetric.overdue_count} overdue task(s) or reschedule them via AI Assistant.`
        : "Zero overdue tasks right now — keep maintaining buffer time between meetings.",
    ];
  }, [activeMetric]);

  return (
    <div className="space-y-5">
      {/* Top Header + Timeframe Pills + Date Range */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-indigo-500/35 bg-indigo-500/15 text-indigo-300">
            <BarChart3 className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Analytics</h1>
            <p className="text-sm text-muted-foreground">
              Track your productivity, time usage, and progress toward your goals
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-card/85 p-1">
            {(["7D", "30D", "90D", "1Y"] as TimeRange[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setRange(item)}
                className={cn(
                  "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                  range === item
                    ? "bg-gradient-to-r from-indigo-500 to-violet-600 text-white shadow-sm shadow-violet-600/30"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-2 rounded-xl border border-border bg-card/85 px-3.5 py-2 text-xs font-medium text-foreground">
            <CalendarIcon className="h-3.5 w-3.5 text-violet-400" />
            <span>{dateRangeText}</span>
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          </div>
        </div>
      </div>

      {/* Row 1: 4 Sparkline KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Task Completion */}
        <div className="relative overflow-hidden rounded-2xl border border-border bg-card/85 p-4 shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-violet-500/40 bg-violet-500/20 text-violet-300">
                <Check className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-medium text-muted-foreground">Task Completion</p>
                <p className="mt-1 text-2xl font-extrabold leading-none text-foreground">
                  {Math.round(activeMetric.completion_rate || 0)}%
                </p>
              </div>
            </div>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <p className="text-[11px] font-medium text-emerald-400">
              ↑ {activeMetric.completed_count}/{activeMetric.total_tasks} tasks completed
            </p>
            <MiniWaveSvg stroke="#a855f7" points="M0,30 Q18,28 32,20 T62,16 T90,8" />
          </div>
        </div>

        {/* Card 2: Productive Time */}
        <div className="relative overflow-hidden rounded-2xl border border-border bg-card/85 p-4 shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-sky-500/40 bg-sky-500/20 text-sky-300">
                <Clock className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-medium text-muted-foreground">Productive Time</p>
                <p className="mt-1 text-2xl font-extrabold leading-none text-foreground">
                  {formatMinutes(activeMetric.actual_minutes || 0)}
                </p>
              </div>
            </div>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <p className="text-[11px] font-medium text-emerald-400">
              ↑ Logged focus in period
            </p>
            <MiniWaveSvg stroke="#38bdf8" points="M0,32 Q22,26 42,22 T70,12 T90,10" />
          </div>
        </div>

        {/* Card 3: Planned vs Actual */}
        <div className="relative overflow-hidden rounded-2xl border border-border bg-card/85 p-4 shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-indigo-500/40 bg-indigo-500/20 text-indigo-300">
                <CalendarIcon className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-medium text-muted-foreground">Planned vs Actual</p>
                <p className="mt-1 text-2xl font-extrabold leading-none text-foreground">
                  {adherencePct}%
                </p>
              </div>
            </div>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <p className="text-[11px] font-medium text-emerald-400">
              ↑ {formatMinutes(activeMetric.planned_minutes || 0)} planned adherence
            </p>
            <MiniWaveSvg stroke="#818cf8" points="M0,28 Q20,30 38,18 T68,20 T90,9" />
          </div>
        </div>

        {/* Card 4: Overdue Tasks */}
        <div className="relative overflow-hidden rounded-2xl border border-border bg-card/85 p-4 shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-rose-500/40 bg-rose-500/20 text-rose-300">
                <Flame className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-medium text-muted-foreground">Overdue Tasks</p>
                <p className="mt-1 text-2xl font-extrabold leading-none text-foreground">
                  {activeMetric.overdue_count || 0}
                </p>
              </div>
            </div>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <p
              className={cn(
                "text-[11px] font-medium",
                (activeMetric.overdue_count || 0) === 0 ? "text-emerald-400" : "text-rose-400"
              )}
            >
              Pending: {activeMetric.pending_count || 0} tasks
            </p>
            <MiniWaveSvg stroke="#fb7185" points="M0,18 Q18,28 38,16 T66,24 T90,26" />
          </div>
        </div>
      </div>

      {/* Row 2: Task Completion Trend + Time Allocation Donut */}
      <div className="grid gap-5 xl:grid-cols-[1.28fr_0.95fr]">
        {/* Left: Task Completion Trend Bar + Smooth Line Chart */}
        <section className="rounded-2xl border border-border bg-card/85 p-5 shadow-lg">
          <div className="mb-4 flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-violet-400" />
            <h2 className="text-base font-bold text-foreground">Task Completion Trend</h2>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trendData} margin={{ top: 24, right: 12, left: -18, bottom: 8 }}>
                <defs>
                  <linearGradient id="trendBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#818cf8" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#4f46e5" stopOpacity={0.55} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: number) => [`${value}%`, "Completion"]}
                  contentStyle={{
                    background: "#121324",
                    border: "1px solid rgba(139,92,246,0.35)",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="pct" fill="url(#trendBarGrad)" radius={[8, 8, 4, 4]} barSize={36}>
                  <LabelList
                    dataKey="pct"
                    position="top"
                    formatter={(v: number) => `${v}%`}
                    style={{ fill: "#e2e8f0", fontSize: 11, fontWeight: 600 }}
                  />
                </Bar>
                <Line
                  type="monotone"
                  dataKey="pct"
                  stroke="#c084fc"
                  strokeWidth={2.2}
                  dot={{ r: 3.5, fill: "#ffffff", stroke: "#c084fc", strokeWidth: 2 }}
                  activeDot={{ r: 5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Right: Donut Time Allocation by Category */}
        <section className="rounded-2xl border border-border bg-card/85 p-5 shadow-lg">
          <div className="mb-4 flex items-center gap-2">
            <Clock className="h-4 w-4 text-violet-400" />
            <h2 className="text-base font-bold text-foreground">Time Allocation by Category</h2>
          </div>

          <div className="grid items-center gap-4 sm:grid-cols-[190px_1fr]">
            <div className="relative mx-auto h-48 w-48">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryBreakdown.slices}
                    dataKey="minutes"
                    nameKey="category"
                    innerRadius={56}
                    outerRadius={82}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {categoryBreakdown.slices.map((slice, idx) => (
                      <Cell
                        key={slice.category}
                        fill={
                          slice.isPlaceholder
                            ? "#334155"
                            : DONUT_COLORS[idx % DONUT_COLORS.length]
                        }
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: number) => formatMinutes(val)}
                    contentStyle={{
                      background: "#121324",
                      border: "1px solid rgba(139,92,246,0.35)",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-lg font-extrabold text-foreground">
                  {formatMinutes(categoryBreakdown.totalMinutes)}
                </span>
                <span className="text-[11px] text-muted-foreground">Total Time</span>
              </div>
            </div>

            <div className="space-y-2.5">
              {categoryBreakdown.slices.map((slice, idx) => (
                <div
                  key={slice.category}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: slice.isPlaceholder
                          ? "#475569"
                          : DONUT_COLORS[idx % DONUT_COLORS.length],
                      }}
                    />
                    <span className="truncate font-medium text-foreground">{slice.category}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 font-mono text-[11px]">
                    <span className="font-semibold text-foreground">{slice.pct}%</span>
                    <span className="w-14 text-right text-muted-foreground">
                      {slice.isPlaceholder ? "0m" : formatMinutes(slice.minutes)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Row 3: Weekly Activity Heatmap + Goals Progress + AI Insights */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Column 1: Weekly Activity Heat-Matrix */}
        <section className="rounded-2xl border border-border bg-card/85 p-5 shadow-lg flex flex-col justify-between">
          <div>
            <div className="mb-4 flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-violet-400" />
              <h2 className="text-base font-bold text-foreground">Weekly Activity</h2>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-[64px_repeat(7,1fr)] gap-1.5 text-center text-[10px] font-medium text-muted-foreground">
                <div />
                {HEATMAP_COLS.map((day) => (
                  <div key={day}>{day}</div>
                ))}
              </div>

              {HEATMAP_ROWS.map((rowName, rIdx) => (
                <div
                  key={rowName}
                  className="grid grid-cols-[64px_repeat(7,1fr)] items-center gap-1.5"
                >
                  <span className="text-[11px] font-medium text-muted-foreground">{rowName}</span>
                  {HEATMAP_COLS.map((day, cIdx) => {
                    const level = heatmapLevels[rIdx]?.[cIdx] ?? 0;
                    return (
                      <div
                        key={`${rowName}-${day}`}
                        title={`${rowName} · ${day}: activity level ${level}`}
                        className={cn(
                          "aspect-square rounded-md border transition",
                          HEAT_CELL_CLASSES[level]
                        )}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-muted-foreground">
            <span>Less</span>
            {HEAT_CELL_CLASSES.map((cls, i) => (
              <span key={i} className={cn("h-3 w-3 rounded-[4px] border", cls)} />
            ))}
            <span>More</span>
          </div>
        </section>

        {/* Column 2: Goals Progress */}
        <section className="rounded-2xl border border-border bg-card/85 p-5 shadow-lg">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-violet-400" />
              <h2 className="text-base font-bold text-foreground">Goals Progress</h2>
            </div>
            <Link to="/goals" className="text-xs font-semibold text-violet-400 hover:text-violet-300">
              View All →
            </Link>
          </div>

          {goals.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border p-6 text-center">
              <p className="text-xs text-muted-foreground">No goals tracked yet.</p>
              <Link
                to="/goals"
                className="mt-2 text-xs font-semibold text-violet-400 hover:underline"
              >
                Create your first goal →
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {goals.slice(0, 4).map((goal, idx) => {
                const Icon = getGoalIcon(goal.title, idx);
                const pct = Math.max(0, Math.min(100, Math.round(goal.progress || 0)));
                return (
                  <div key={goal.id} className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-500/35 bg-indigo-500/15 text-indigo-300">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-foreground">{goal.title}</span>
                        <span className="shrink-0 font-bold text-foreground">{pct}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Column 3: AI Productivity Insights */}
        <section className="rounded-2xl border border-border bg-card/85 p-5 shadow-lg">
          <div className="mb-4 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-violet-400" />
            <h2 className="text-base font-bold text-foreground">AI Productivity Insights</h2>
          </div>

          <div className="space-y-3">
            {insightCards.map((ins, i) => {
              const Icon = i === 0 ? TrendingUp : i === 1 ? CalendarIcon : Zap;
              const tone =
                i === 0
                  ? "border-violet-500/35 bg-gradient-to-r from-violet-950/60 to-indigo-950/35"
                  : "border-border bg-background/60";
              return (
                <div
                  key={i}
                  className={cn("flex items-start gap-3 rounded-xl border p-3.5", tone)}
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-500/20 text-violet-300">
                    <Icon className="h-4 w-4" />
                  </span>
                  <p className="text-xs leading-relaxed text-slate-200">{ins}</p>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
