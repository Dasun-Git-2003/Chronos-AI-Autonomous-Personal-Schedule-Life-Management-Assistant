import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  Briefcase,
  Cake,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  Film,
  Heart,
  Laptop,
  MapPin,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Users,
  Utensils,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/services/api";
import type { CalendarEvent, DailyPlan, SpecialEvent, Task } from "@/types";

type CalendarView = "Day" | "Week" | "Month" | "Agenda";
type ColorTone = "emerald" | "blue" | "violet" | "amber" | "pink" | "slate";

interface UnifiedCalendarEntry {
  id: string;
  rawCalendarEvent?: CalendarEvent;
  title: string;
  description?: string | null;
  location?: string | null;
  dateKey: string;
  startMinutes: number;
  endMinutes: number;
  allDay: boolean;
  category: string;
  sourceKind: "calendar" | "special" | "plan" | "deadline";
  tone: ColorTone;
}

const WEEKDAYS_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const GRID_START_HOUR = 6;
const GRID_END_HOUR = 22;
const HOUR_HEIGHT_PX = 54;

const TONE_CLASSES: Record<ColorTone, { card: string; iconBg: string; dot: string }> = {
  emerald: {
    card: "border-emerald-500/45 bg-emerald-950/80 text-emerald-100 hover:border-emerald-400/70",
    iconBg: "bg-emerald-500/25 text-emerald-300",
    dot: "bg-emerald-400",
  },
  blue: {
    card: "border-blue-500/45 bg-[#12264d]/90 text-blue-100 hover:border-blue-400/70",
    iconBg: "bg-blue-500/25 text-sky-300",
    dot: "bg-sky-400",
  },
  violet: {
    card: "border-violet-500/45 bg-[#24164a]/90 text-violet-100 hover:border-violet-400/70",
    iconBg: "bg-violet-500/25 text-violet-300",
    dot: "bg-violet-400",
  },
  amber: {
    card: "border-amber-500/45 bg-[#3c2312]/90 text-amber-100 hover:border-amber-400/70",
    iconBg: "bg-amber-500/25 text-amber-300",
    dot: "bg-amber-400",
  },
  pink: {
    card: "border-pink-500/45 bg-[#44153c]/90 text-pink-100 hover:border-pink-400/70",
    iconBg: "bg-pink-500/25 text-pink-300",
    dot: "bg-pink-400",
  },
  slate: {
    card: "border-slate-500/40 bg-slate-800/85 text-slate-100 hover:border-slate-400/65",
    iconBg: "bg-slate-500/25 text-slate-300",
    dot: "bg-slate-400",
  },
};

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

function getMondayOfWeek(d: Date): Date {
  const day = d.getDay();
  const diff = (day + 6) % 7;
  return addDays(new Date(d.getFullYear(), d.getMonth(), d.getDate()), -diff);
}

function formatHourLabel(hour: number): string {
  if (hour === 12) return "12:00 PM";
  if (hour > 12) return `${hour - 12}:00 PM`;
  return `${hour}:00 AM`;
}

function formatMinutesCompact(mins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, mins));
  const h24 = Math.floor(clamped / 60);
  const m = clamped % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

function parseMinutesFromIso(iso: string): { dateKey: string; minutes: number } {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) {
    const rawDate = iso.slice(0, 10);
    return { dateKey: rawDate, minutes: 9 * 60 };
  }
  return {
    dateKey: toDateKey(dt),
    minutes: dt.getHours() * 60 + dt.getMinutes(),
  };
}

function inferTone(title: string, category?: string | null, sourceKind?: string): ColorTone {
  const lower = `${title} ${category || ""}`.toLowerCase();
  if (sourceKind === "special" || /birthday|anniversary|christmas|family|english|movie|relax/.test(lower)) {
    return "pink";
  }
  if (/lunch|dinner|meal|breakfast|break/.test(lower)) return "amber";
  if (/routine|gym|workout|run|fitness|health/.test(lower)) return "emerald";
  if (/review|evening/.test(lower)) return "slate";
  if (/research|project|assignment|internship|planning|book|study review|work/.test(lower)) {
    return "violet";
  }
  if (/lecture|course|computer vision|ml|meeting|sync|interview|education/.test(lower)) {
    return "blue";
  }
  return category === "Personal" ? "pink" : category === "Health" ? "emerald" : "blue";
}

function pickEntryIcon(title: string, category?: string | null, sourceKind?: string) {
  const lower = `${title} ${category || ""}`.toLowerCase();
  if (sourceKind === "special" || /birthday/.test(lower)) return Cake;
  if (/anniversary|family/.test(lower)) return Heart;
  if (/gym|workout|run/.test(lower)) return Dumbbell;
  if (/routine/.test(lower)) return CheckCircle2;
  if (/lunch|dinner|meal|break/.test(lower)) return Utensils;
  if (/meeting|sync|team/.test(lower)) return Users;
  if (/interview|project|work/.test(lower)) return Briefcase;
  if (/movie|relax/.test(lower)) return Film;
  if (/book|study|lecture|course|ml|vision|research/.test(lower)) return BookOpen;
  if (/ai|github|code|cs50|dev/.test(lower)) return Laptop;
  return Clock;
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

interface PositionedEntry {
  entry: UnifiedCalendarEntry;
  colIndex: number;
  colCount: number;
  clampedStart: number;
  clampedEnd: number;
}

function layoutTimedEntries(items: UnifiedCalendarEntry[]): PositionedEntry[] {
  const minGrid = GRID_START_HOUR * 60;
  const maxGrid = (GRID_END_HOUR + 1) * 60;

  const normalized = [...items]
    .map((entry) => {
      const clampedStart = Math.max(minGrid, Math.min(maxGrid - 30, entry.startMinutes));
      const clampedEnd = Math.min(maxGrid, Math.max(clampedStart + 30, entry.endMinutes));
      return { entry, clampedStart, clampedEnd };
    })
    .sort((a, b) => a.clampedStart - b.clampedStart || b.clampedEnd - a.clampedEnd);

  const clusters: Array<typeof normalized> = [];
  let currentCluster: typeof normalized = [];
  let clusterMaxEnd = -1;

  for (const item of normalized) {
    if (currentCluster.length === 0 || item.clampedStart < clusterMaxEnd) {
      currentCluster.push(item);
      clusterMaxEnd = Math.max(clusterMaxEnd, item.clampedEnd);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterMaxEnd = item.clampedEnd;
    }
  }
  if (currentCluster.length > 0) clusters.push(currentCluster);

  const positioned: PositionedEntry[] = [];
  for (const cluster of clusters) {
    const laneEnds: number[] = [];
    const placed: Array<{ item: (typeof normalized)[number]; colIndex: number }> = [];

    for (const item of cluster) {
      let assigned = laneEnds.findIndex((endMin) => endMin <= item.clampedStart);
      if (assigned === -1) {
        assigned = laneEnds.length;
        laneEnds.push(item.clampedEnd);
      } else {
        laneEnds[assigned] = item.clampedEnd;
      }
      placed.push({ item, colIndex: assigned });
    }

    const colCount = Math.max(1, laneEnds.length);
    for (const p of placed) {
      positioned.push({
        entry: p.item.entry,
        colIndex: p.colIndex,
        colCount,
        clampedStart: p.item.clampedStart,
        clampedEnd: p.item.clampedEnd,
      });
    }
  }

  return positioned;
}

export function CalendarPage() {
  const qc = useQueryClient();
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [miniMonth, setMiniMonth] = useState<Date>(() => new Date());
  const [view, setView] = useState<CalendarView>("Week");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<UnifiedCalendarEntry | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState("Work");

  const { data: calEvents = [] } = useQuery({
    queryKey: ["calendar-events"],
    queryFn: () => apiFetch<CalendarEvent[]>("/calendar/events"),
  });

  const { data: specialEvents = [] } = useQuery({
    queryKey: ["special-events"],
    queryFn: () => apiFetch<SpecialEvent[]>("/special-events"),
  });

  const { data: tasks = [] } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiFetch<Task[]>("/tasks"),
  });

  const { data: todayPlan } = useQuery({
    queryKey: ["today-plan"],
    queryFn: () => apiFetch<DailyPlan>("/plans/today"),
  });

  const syncMutation = useMutation({
    mutationFn: () => apiFetch<{ synced?: number; message?: string }>("/calendar/sync", { method: "POST" }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ["calendar-events"] });
      setSyncNotice(res?.message || "Calendar synchronized.");
      setTimeout(() => setSyncNotice(null), 4000);
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch("/calendar/events", {
        method: "POST",
        body: JSON.stringify({
          title,
          description: description || null,
          start_time: new Date(startTime).toISOString(),
          end_time: new Date(endTime).toISOString(),
          location: location || null,
          category,
        }),
      }),
    onSuccess: () => {
      setCreateOpen(false);
      setTitle("");
      setDescription("");
      setStartTime("");
      setEndTime("");
      setLocation("");
      void qc.invalidateQueries({ queryKey: ["calendar-events"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (eventId: string) =>
      apiFetch(`/calendar/events/${eventId}`, { method: "DELETE" }),
    onSuccess: () => {
      setSelectedEntry(null);
      void qc.invalidateQueries({ queryKey: ["calendar-events"] });
    },
  });

  // Merge Calendar Events + Special Events + Today's AI Plan + Task Deadlines
  const entries = useMemo<UnifiedCalendarEntry[]>(() => {
    const list: UnifiedCalendarEntry[] = [];
    const seenTitleDate = new Set<string>();

    for (const ev of calEvents) {
      const cat = ev.category || "Work";
      if (categoryFilter && categoryFilter !== cat) continue;
      const startParsed = parseMinutesFromIso(ev.start_time);
      const endParsed = parseMinutesFromIso(ev.end_time);
      const endMins =
        endParsed.dateKey === startParsed.dateKey && endParsed.minutes > startParsed.minutes
          ? endParsed.minutes
          : startParsed.minutes + 60;

      seenTitleDate.add(`${startParsed.dateKey}|${ev.title.trim().toLowerCase()}`);
      list.push({
        id: `cal-${ev.id}`,
        rawCalendarEvent: ev,
        title: ev.title,
        description: ev.description,
        location: ev.location,
        dateKey: startParsed.dateKey,
        startMinutes: startParsed.minutes,
        endMinutes: endMins,
        allDay: Boolean(ev.all_day),
        category: cat,
        sourceKind: "calendar",
        tone: inferTone(ev.title, cat, "calendar"),
      });
    }

    for (const se of specialEvents) {
      if (!se.next_occurrence) continue;
      if (categoryFilter && categoryFilter !== "Special") continue;
      const dateKey = se.next_occurrence.slice(0, 10);
      list.push({
        id: `sp-${se.id}`,
        title: se.title,
        description: se.notes || (se.person_name ? `${se.person_name} (${se.event_type})` : se.event_type),
        dateKey,
        startMinutes: 0,
        endMinutes: 60,
        allDay: true,
        category: "Special",
        sourceKind: "special",
        tone: inferTone(se.title, "Special", "special"),
      });
    }

    if (todayPlan?.generated_schedule?.length && !categoryFilter) {
      for (let i = 0; i < todayPlan.generated_schedule.length; i++) {
        const blk = todayPlan.generated_schedule[i];
        const startParsed = parseMinutesFromIso(blk.start_time);
        const endParsed = parseMinutesFromIso(blk.end_time);
        const dedupKey = `${startParsed.dateKey}|${blk.title.trim().toLowerCase()}`;
        if (seenTitleDate.has(dedupKey)) continue;
        seenTitleDate.add(dedupKey);
        const endMins =
          endParsed.minutes > startParsed.minutes
            ? endParsed.minutes
            : startParsed.minutes + Math.max(30, blk.duration_minutes || 45);
        list.push({
          id: `plan-${i}-${blk.start_time}`,
          title: blk.title,
          description: blk.reason || `Scheduled ${blk.block_type} block`,
          dateKey: startParsed.dateKey,
          startMinutes: startParsed.minutes,
          endMinutes: endMins,
          allDay: false,
          category: blk.category || "Schedule",
          sourceKind: "plan",
          tone: inferTone(blk.title, blk.category, "plan"),
        });
      }
    }

    for (const t of tasks) {
      if (!t.deadline || t.status === "Completed") continue;
      if (categoryFilter && categoryFilter !== "Deadlines") continue;
      const parsed = parseMinutesFromIso(t.deadline);
      const startMins = Math.max(GRID_START_HOUR * 60, Math.min(20 * 60, parsed.minutes || 17 * 60));
      list.push({
        id: `task-${t.id}`,
        title: `Due: ${t.title}`,
        description: t.description || `Priority: ${t.priority}`,
        dateKey: parsed.dateKey,
        startMinutes: startMins,
        endMinutes: startMins + Math.max(30, Math.min(90, t.estimated_duration_minutes || 45)),
        allDay: false,
        category: "Deadlines",
        sourceKind: "deadline",
        tone: "violet",
      });
    }

    return list;
  }, [calEvents, specialEvents, todayPlan, tasks, categoryFilter]);

  const entriesByDate = useMemo(() => {
    const map: Record<string, UnifiedCalendarEntry[]> = {};
    for (const item of entries) {
      if (!map[item.dateKey]) map[item.dateKey] = [];
      map[item.dateKey].push(item);
    }
    return map;
  }, [entries]);

  const weekDays = useMemo(() => {
    const mon = getMondayOfWeek(selectedDate);
    return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  }, [selectedDate]);

  const visibleColumns = useMemo(() => {
    return view === "Day" ? [selectedDate] : weekDays;
  }, [view, selectedDate, weekDays]);

  const selectedDateKey = toDateKey(selectedDate);
  const todayKey = toDateKey(new Date());

  const dateRangeLabel = useMemo(() => {
    if (view === "Day") {
      return selectedDate.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }
    if (view === "Month") {
      return selectedDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    }
    const start = weekDays[0];
    const end = weekDays[6];
    const startStr = start.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const endStr =
      start.getMonth() === end.getMonth()
        ? `${end.getDate()}, ${end.getFullYear()}`
        : `${end.toLocaleDateString("en-US", { month: "short", day: "numeric" })}, ${end.getFullYear()}`;
    return `${startStr} – ${endStr}`;
  }, [view, selectedDate, weekDays]);

  const handleNavigate = (direction: -1 | 1) => {
    const delta = view === "Day" ? direction : view === "Month" ? direction * 30 : direction * 7;
    const next = addDays(selectedDate, delta);
    setSelectedDate(next);
    setMiniMonth(new Date(next.getFullYear(), next.getMonth(), 1));
  };

  const handleToday = () => {
    const now = new Date();
    setSelectedDate(now);
    setMiniMonth(new Date(now.getFullYear(), now.getMonth(), 1));
  };

  const openCreateModalForSlot = (dateKey: string, hour = 9) => {
    const startH = String(hour).padStart(2, "0");
    const endH = String(Math.min(23, hour + 1)).padStart(2, "0");
    setStartTime(`${dateKey}T${startH}:00`);
    setEndTime(`${dateKey}T${endH}:00`);
    setCreateOpen(true);
  };

  const miniMonthCells = useMemo(() => buildMiniMonthCells(miniMonth), [miniMonth]);

  // Upcoming events chronological feed (compact: top 4 from today onward)
  const upcomingFeed = useMemo(() => {
    return [...entries]
      .filter((item) => item.dateKey >= todayKey)
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.startMinutes - b.startMinutes)
      .slice(0, 4);
  }, [entries, todayKey]);

  const agendaGroups = useMemo(() => {
    const sorted = [...entries].sort(
      (a, b) => a.dateKey.localeCompare(b.dateKey) || Number(b.allDay) - Number(a.allDay) || a.startMinutes - b.startMinutes
    );
    const groups: Array<{ dateKey: string; items: UnifiedCalendarEntry[] }> = [];
    for (const item of sorted) {
      const last = groups[groups.length - 1];
      if (!last || last.dateKey !== item.dateKey) {
        groups.push({ dateKey: item.dateKey, items: [item] });
      } else {
        last.items.push(item);
      }
    }
    return groups;
  }, [entries]);

  const monthCells = useMemo(() => buildMiniMonthCells(selectedDate), [selectedDate]);
  const hoursList = useMemo(
    () => Array.from({ length: GRID_END_HOUR - GRID_START_HOUR + 1 }, (_, i) => GRID_START_HOUR + i),
    []
  );

  return (
    <div className="space-y-5">
      {/* Top Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Calendar</h1>
          <p className="text-sm text-muted-foreground">
            Manage your events, schedule and important dates
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {syncNotice && (
            <span className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300">
              {syncNotice}
            </span>
          )}

          <button
            type="button"
            aria-label="Sync Google Calendar"
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-card/85 px-4 py-2 text-sm font-medium text-foreground transition hover:border-violet-500/40 hover:bg-muted disabled:opacity-60"
          >
            {syncMutation.isPending ? (
              <RefreshCw className="h-4 w-4 animate-spin text-sky-400" />
            ) : (
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-indigo-600 shadow-xs">
                G
              </span>
            )}
            <span>{syncMutation.isPending ? "Syncing..." : "Sync with Google"}</span>
          </button>

          <button
            type="button"
            onClick={() => openCreateModalForSlot(selectedDateKey, 9)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 transition hover:brightness-110"
            style={{
              background: "linear-gradient(90deg, #6366f1 0%, #7c3aed 55%, #9333ea 100%)",
            }}
          >
            <Plus className="h-4 w-4" />
            New Event
          </button>
        </div>
      </div>

      {/* Main Split Workspace: Calendar Canvas + Compact Right Sidebar */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_248px]">
        {/* Left Main Calendar Surface */}
        <div className="overflow-hidden rounded-2xl border border-border bg-card/75 shadow-xl backdrop-blur-sm">
          {/* Toolbar Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card/90 px-4 py-3">
            {/* View Tabs */}
            <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-muted/60 p-1">
              {(["Day", "Week", "Month", "Agenda"] as CalendarView[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setView(tab)}
                  className={cn(
                    "cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition",
                    view === tab
                      ? "bg-gradient-to-r from-indigo-500 to-violet-600 text-white shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Date Navigator */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Previous period"
                onClick={() => handleNavigate(-1)}
                className="cursor-pointer rounded-lg border border-border bg-muted/40 p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[165px] text-center text-sm font-semibold text-foreground">
                {dateRangeLabel}
              </span>
              <button
                type="button"
                aria-label="Next period"
                onClick={() => handleNavigate(1)}
                className="cursor-pointer rounded-lg border border-border bg-muted/40 p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Today + Optional Filter */}
            <div className="flex items-center gap-2">
              <Select
                aria-label="Filter calendar category"
                className="h-8 w-36 text-xs"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="">All Events</option>
                <option value="Work">Work</option>
                <option value="Education">Education</option>
                <option value="Personal">Personal</option>
                <option value="Health">Health</option>
                <option value="Special">Special Dates</option>
                <option value="Deadlines">Deadlines</option>
              </Select>
              <button
                type="button"
                onClick={handleToday}
                className="cursor-pointer rounded-xl border border-border bg-muted/50 px-3.5 py-1.5 text-xs font-semibold text-foreground transition hover:bg-muted"
              >
                Today
              </button>
            </div>
          </div>

          {/* VIEW 1 & 2: WEEK OR DAY TIMELINE GRID */}
          {(view === "Week" || view === "Day") && (
            <div className="overflow-x-auto">
              <div className={view === "Week" ? "min-w-[820px]" : "min-w-full"}>
                {/* Day Column Headers */}
                <div
                  className={cn(
                    "grid border-b border-border bg-card/60",
                    view === "Week" ? "grid-cols-[72px_repeat(7,1fr)]" : "grid-cols-[72px_1fr]"
                  )}
                >
                  <div className="border-r border-border/60 p-2" />
                  {visibleColumns.map((colDate) => {
                    const key = toDateKey(colDate);
                    const isSelected = key === selectedDateKey;
                    const isToday = key === todayKey;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedDate(colDate)}
                        className="flex cursor-pointer flex-col items-center justify-center border-r border-border/50 py-2.5 last:border-r-0 hover:bg-muted/30"
                      >
                        <span
                          className={cn(
                            "flex flex-col items-center rounded-xl px-4 py-1 transition",
                            isSelected
                              ? "bg-gradient-to-b from-indigo-500 to-violet-600 text-white shadow-md shadow-violet-600/25"
                              : isToday
                                ? "bg-violet-500/15 text-violet-300 ring-1 ring-violet-400/35"
                                : "text-muted-foreground"
                          )}
                        >
                          <span className="text-xs font-semibold">
                            {colDate.toLocaleDateString("en-US", { weekday: "short" })}
                          </span>
                          <span
                            className={cn(
                              "text-[11px]",
                              isSelected ? "text-violet-100" : "text-muted-foreground"
                            )}
                          >
                            {colDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* All-Day Banner Row (Birthdays, Anniversaries, All-day events) */}
                {visibleColumns.some((d) => (entriesByDate[toDateKey(d)] || []).some((e) => e.allDay)) && (
                  <div
                    className={cn(
                      "grid border-b border-border bg-muted/20",
                      view === "Week" ? "grid-cols-[72px_repeat(7,1fr)]" : "grid-cols-[72px_1fr]"
                    )}
                  >
                    <div className="flex items-center justify-end border-r border-border/60 px-2 py-1.5 text-[10px] font-medium text-muted-foreground">
                      All day
                    </div>
                    {visibleColumns.map((colDate) => {
                      const key = toDateKey(colDate);
                      const allDayItems = (entriesByDate[key] || []).filter((e) => e.allDay);
                      return (
                        <div key={key} className="space-y-1 border-r border-border/50 p-1.5 last:border-r-0">
                          {allDayItems.map((item) => {
                            const Icon = pickEntryIcon(item.title, item.category, item.sourceKind);
                            const tone = TONE_CLASSES[item.tone];
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => setSelectedEntry(item)}
                                className={cn(
                                  "flex w-full cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-left text-[11px] font-semibold transition",
                                  tone.card
                                )}
                              >
                                <Icon className="h-3.5 w-3.5 shrink-0" />
                                <div className="min-w-0">
                                  <p className="truncate">{item.title}</p>
                                  <p className="text-[9.5px] opacity-75">(All day)</p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Hourly Scrollable Grid */}
                <div className="relative max-h-[650px] overflow-y-auto">
                  <div
                    className={cn(
                      "relative grid",
                      view === "Week" ? "grid-cols-[72px_repeat(7,1fr)]" : "grid-cols-[72px_1fr]"
                    )}
                    style={{ height: `${hoursList.length * HOUR_HEIGHT_PX}px` }}
                  >
                    {/* Left Hour Gutter */}
                    <div className="border-r border-border/60 bg-card/40">
                      {hoursList.map((hour, idx) => (
                        <div
                          key={hour}
                          className="relative flex justify-end pr-2.5 text-[11px] font-medium text-muted-foreground"
                          style={{ height: `${HOUR_HEIGHT_PX}px` }}
                        >
                          <span className={idx === 0 ? "translate-y-0.5" : "-translate-y-2"}>
                            {formatHourLabel(hour)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Day Columns with Overlap-Safe Positioned Event Blocks */}
                    {visibleColumns.map((colDate) => {
                      const key = toDateKey(colDate);
                      const timedItems = (entriesByDate[key] || []).filter((e) => !e.allDay);
                      const positionedItems = layoutTimedEntries(timedItems);
                      const isSelectedCol = key === selectedDateKey;
                      return (
                        <div
                          key={key}
                          className={cn(
                            "relative border-r border-border/50 last:border-r-0",
                            isSelectedCol && "bg-violet-500/[0.03]"
                          )}
                        >
                          {/* Clickable Hour Slots */}
                          {hoursList.map((hour) => (
                            <button
                              key={hour}
                              type="button"
                              aria-label={`Add event on ${key} at ${formatHourLabel(hour)}`}
                              onClick={() => openCreateModalForSlot(key, hour)}
                              className="block w-full cursor-pointer border-b border-border/35 transition hover:bg-violet-500/10"
                              style={{ height: `${HOUR_HEIGHT_PX}px` }}
                            />
                          ))}

                          {/* Positioned Event Blocks (Side-by-Side on Overlap) */}
                          {positionedItems.map(({ entry: item, colIndex, colCount, clampedStart, clampedEnd }) => {
                            const startOffsetMins = clampedStart - GRID_START_HOUR * 60;
                            const durationMins = Math.max(30, clampedEnd - clampedStart);
                            const topPx = (startOffsetMins / 60) * HOUR_HEIGHT_PX;
                            const heightPx = Math.max(
                              26,
                              (durationMins / 60) * HOUR_HEIGHT_PX - 3
                            );
                            const widthPct = 100 / colCount;
                            const leftPct = colIndex * widthPct;
                            const tone = TONE_CLASSES[item.tone];
                            const Icon = pickEntryIcon(item.title, item.category, item.sourceKind);

                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedEntry(item);
                                }}
                                style={{
                                  top: `${topPx + 1.5}px`,
                                  height: `${heightPx}px`,
                                  left: `calc(${leftPct}% + 3px)`,
                                  width: `calc(${widthPct}% - 6px)`,
                                }}
                                className={cn(
                                  "absolute z-10 flex cursor-pointer items-start gap-1.5 overflow-hidden rounded-lg border px-1.5 py-1 text-left shadow-sm transition hover:z-20",
                                  tone.card
                                )}
                              >
                                <span
                                  className={cn(
                                    "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded",
                                    tone.iconBg
                                  )}
                                >
                                  <Icon className="h-2.5 w-2.5" />
                                </span>
                                <div className="min-w-0 leading-tight">
                                  <p className="truncate text-[11px] font-semibold">{item.title}</p>
                                  {heightPx >= 40 && (
                                    <p className="mt-0.5 truncate text-[9.5px] opacity-80">
                                      {formatMinutesCompact(item.startMinutes)} –{" "}
                                      {formatMinutesCompact(item.endMinutes)}
                                    </p>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VIEW 3: MONTH GRID */}
          {view === "Month" && (
            <div className="p-3">
              <div className="grid grid-cols-7 border-b border-border pb-2 text-center text-xs font-semibold text-muted-foreground">
                {WEEKDAYS_SHORT.map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>
              <div className="mt-1 grid grid-cols-7 gap-1.5">
                {monthCells.map(({ date, inMonth }) => {
                  const key = toDateKey(date);
                  const dayEntries = entriesByDate[key] || [];
                  const isSelected = key === selectedDateKey;
                  const isToday = key === todayKey;

                  return (
                    <div
                      key={key}
                      onClick={() => {
                        setSelectedDate(date);
                        openCreateModalForSlot(key, 9);
                      }}
                      className={cn(
                        "min-h-[96px] cursor-pointer rounded-xl border p-2 transition",
                        inMonth
                          ? "border-border/70 bg-card/80 hover:border-violet-500/45"
                          : "border-transparent bg-muted/20 opacity-45",
                        isSelected && "ring-2 ring-violet-500/60"
                      )}
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <span
                          className={cn(
                            "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold",
                            isToday
                              ? "bg-violet-600 text-white"
                              : "text-foreground"
                          )}
                        >
                          {date.getDate()}
                        </span>
                        {dayEntries.length > 0 && (
                          <span className="text-[10px] text-muted-foreground">
                            {dayEntries.length}
                          </span>
                        )}
                      </div>
                      <div className="space-y-1">
                        {dayEntries.slice(0, 3).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedEntry(item);
                            }}
                            className={cn(
                              "block w-full truncate rounded-md border px-1.5 py-0.5 text-left text-[10px] font-medium",
                              TONE_CLASSES[item.tone].card
                            )}
                          >
                            {item.title}
                          </button>
                        ))}
                        {dayEntries.length > 3 && (
                          <p className="text-[10px] font-medium text-violet-300">
                            +{dayEntries.length - 3} more
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* VIEW 4: GROUPED AGENDA TIMELINE */}
          {view === "Agenda" && (
            <div className="max-h-[680px] space-y-5 overflow-y-auto p-4 sm:p-5">
              {agendaGroups.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                  No events or special dates scheduled yet. Click <strong>+ New Event</strong> to add one.
                </div>
              ) : (
                agendaGroups.map((group) => {
                  const dt = new Date(`${group.dateKey}T12:00:00`);
                  const isToday = group.dateKey === todayKey;
                  const weekday = dt.toLocaleDateString("en-US", { weekday: "short" });
                  const dayNum = dt.getDate();
                  const fullLabel = dt.toLocaleDateString("en-US", {
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  });

                  return (
                    <div key={group.dateKey} className="space-y-2.5">
                      {/* Date Group Header */}
                      <div className="flex items-center justify-between border-b border-border/70 pb-2">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={cn(
                              "flex h-9 w-9 flex-col items-center justify-center rounded-xl border text-center leading-none",
                              isToday
                                ? "border-violet-500/50 bg-gradient-to-b from-indigo-500 to-violet-600 text-white shadow-sm"
                                : "border-border bg-muted/50 text-foreground"
                            )}
                          >
                            <span className="text-[9px] font-semibold uppercase opacity-80">
                              {weekday}
                            </span>
                            <span className="mt-0.5 text-xs font-bold">{dayNum}</span>
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-foreground">{fullLabel}</span>
                              {isToday && (
                                <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-300">
                                  Today
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                              {group.items.length} scheduled item{group.items.length === 1 ? "" : "s"}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => openCreateModalForSlot(group.dateKey, 9)}
                          className="cursor-pointer rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition hover:border-violet-500/40 hover:text-foreground"
                        >
                          + Add
                        </button>
                      </div>

                      {/* Event Cards for Date */}
                      <div className="space-y-2 pl-2 sm:pl-3">
                        {group.items.map((item) => {
                          const Icon = pickEntryIcon(item.title, item.category, item.sourceKind);
                          const tone = TONE_CLASSES[item.tone];

                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setSelectedEntry(item)}
                              className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/60 px-3.5 py-2.5 text-left transition hover:border-violet-500/45 hover:bg-muted/35"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <span className={cn("h-7 w-1 shrink-0 rounded-full", tone.dot)} />
                                <span
                                  className={cn(
                                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                                    tone.iconBg
                                  )}
                                >
                                  <Icon className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-foreground group-hover:text-violet-300">
                                    {item.title}
                                  </p>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                                    <span className="font-mono">
                                      {item.allDay
                                        ? "All day"
                                        : `${formatMinutesCompact(item.startMinutes)} – ${formatMinutesCompact(item.endMinutes)}`}
                                    </span>
                                    {item.location && (
                                      <>
                                        <span>·</span>
                                        <span className="inline-flex items-center gap-1 truncate">
                                          <MapPin className="h-3 w-3 text-sky-400" />
                                          {item.location}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <span className="shrink-0 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                                {item.category}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Compact Right Companion Sidebar: Mini Calendar + Upcoming Events */}
        <aside className="space-y-3">
          {/* Compact Mini Month Calendar */}
          <div className="rounded-2xl border border-border bg-card/85 p-3 shadow-lg">
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                aria-label="Previous mini month"
                onClick={() =>
                  setMiniMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))
                }
                className="cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="text-xs font-semibold text-foreground">
                {miniMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
              </span>
              <button
                type="button"
                aria-label="Next mini month"
                onClick={() =>
                  setMiniMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))
                }
                className="cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-7 text-center text-[10px] font-medium text-muted-foreground">
              {WEEKDAYS_SHORT.map((d) => (
                <div key={d} className="py-0.5">
                  {d.slice(0, 2)}
                </div>
              ))}
            </div>

            <div className="mt-0.5 grid grid-cols-7 gap-y-0.5 text-center">
              {miniMonthCells.map(({ date, inMonth }) => {
                const key = toDateKey(date);
                const isSelected = key === selectedDateKey;
                const isToday = key === todayKey;
                const dayEntries = entriesByDate[key] || [];
                const hasSpecial = dayEntries.some((e) => e.sourceKind === "special");

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedDate(date)}
                    className="relative flex cursor-pointer flex-col items-center justify-center py-0.5"
                  >
                    <span
                      className={cn(
                        "flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-medium transition",
                        isSelected
                          ? "bg-gradient-to-br from-indigo-500 to-violet-600 font-bold text-white shadow-xs shadow-violet-600/40"
                          : isToday
                            ? "ring-1 ring-violet-400 text-violet-300"
                            : inMonth
                              ? "text-foreground hover:bg-muted"
                              : "text-muted-foreground/35"
                      )}
                    >
                      {date.getDate()}
                    </span>
                    {dayEntries.length > 0 && !isSelected && (
                      <span
                        className={cn(
                          "mt-0.5 h-1 w-1 rounded-full",
                          hasSpecial ? "bg-pink-400" : "bg-sky-400"
                        )}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Compact Upcoming Events Card */}
          <div className="rounded-2xl border border-border bg-card/85 p-3 shadow-lg">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-semibold text-foreground">Upcoming Events</h2>
              <button
                type="button"
                onClick={() => setView("Agenda")}
                className="cursor-pointer text-[11px] font-medium text-violet-400 hover:text-violet-300"
              >
                View All
              </button>
            </div>

            <div className="space-y-1.5">
              {upcomingFeed.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border p-3 text-center text-[11px] text-muted-foreground">
                  No upcoming events yet.
                </p>
              ) : (
                upcomingFeed.map((item) => {
                  const Icon = pickEntryIcon(item.title, item.category, item.sourceKind);
                  const tone = TONE_CLASSES[item.tone];
                  const dateLabel = new Date(`${item.dateKey}T12:00:00`).toLocaleDateString("en-US", {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                  });

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedDate(new Date(`${item.dateKey}T12:00:00`));
                        setSelectedEntry(item);
                      }}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-border/60 bg-muted/25 p-2 text-left transition hover:border-violet-500/40 hover:bg-muted/50"
                    >
                      <span
                        className={cn(
                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                          tone.iconBg
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-semibold text-foreground">
                          {item.title}
                        </p>
                        <p className="truncate text-[10px] text-muted-foreground">
                          {dateLabel} ·{" "}
                          {item.allDay
                            ? "All day"
                            : `${formatMinutesCompact(item.startMinutes)}`}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Create Event Modal */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="Create Calendar Event">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Title</label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Project Sync Meeting"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Start</label>
              <Input
                type="datetime-local"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">End</label>
              <Input
                type="datetime-local"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Category</label>
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="Work">Work</option>
                <option value="Education">Education</option>
                <option value="Personal">Personal</option>
                <option value="Health">Health</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Location</label>
              <Input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Zoom / Office / Room 4B"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Description</label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Creating..." : "Create Event"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Selected Event Details Modal */}
      <Dialog
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        title={selectedEntry?.title || "Event Details"}
      >
        {selectedEntry && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2.5 py-1 font-medium text-violet-300">
                <CalendarIcon className="h-3.5 w-3.5" />
                {new Date(`${selectedEntry.dateKey}T12:00:00`).toLocaleDateString("en-US", {
                  weekday: "long",
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-muted-foreground">
                <Clock className="h-3.5 w-3.5" />
                {selectedEntry.allDay
                  ? "All day"
                  : `${formatMinutesCompact(selectedEntry.startMinutes)} – ${formatMinutesCompact(selectedEntry.endMinutes)}`}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-muted-foreground">
                <Sparkles className="h-3.5 w-3.5" />
                {selectedEntry.category}
              </span>
            </div>

            {selectedEntry.location && (
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <MapPin className="h-4 w-4 text-sky-400" />
                {selectedEntry.location}
              </p>
            )}

            {selectedEntry.description && (
              <p className="rounded-xl border border-border bg-muted/30 p-3 text-sm text-foreground">
                {selectedEntry.description}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              {selectedEntry.rawCalendarEvent && (
                <Button
                  type="button"
                  variant="destructive"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate(selectedEntry.rawCalendarEvent!.id)}
                >
                  <Trash2 className="h-4 w-4" />
                  {deleteMutation.isPending ? "Deleting..." : "Delete Event"}
                </Button>
              )}
              <Button type="button" variant="outline" onClick={() => setSelectedEntry(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
