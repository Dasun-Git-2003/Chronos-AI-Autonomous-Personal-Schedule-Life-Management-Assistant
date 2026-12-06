import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bell,
  BellOff,
  Cake,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Flag,
  Gift,
  Heart,
  Pencil,
  Plus,
  RefreshCw,
  Repeat,
  Settings2,
  Sparkles,
  Star,
  Trash2,
  Users,
} from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/services/api";
import type { SpecialEvent } from "@/types";

const WEEKDAYS_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const DEFAULT_REMINDER_OPTIONS = [
  { days: 7, label: "7 days before" },
  { days: 3, label: "3 days before" },
  { days: 1, label: "1 day before" },
  { days: 0, label: "On the day" },
];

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

function buildMonthCells(monthDate: Date): Array<{ date: Date; inMonth: boolean }> {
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

function classifySpecialType(evType: string): "birthday" | "anniversary" | "milestone" | "other" {
  const low = evType.toLowerCase();
  if (low === "birthday") return "birthday";
  if (low.includes("anniversary")) return "anniversary";
  if (low === "milestone") return "milestone";
  return "other";
}

function getSpecialVisuals(ev: SpecialEvent, idx: number) {
  const kind = classifySpecialType(ev.event_type);
  if (kind === "anniversary") {
    return {
      icon: Heart,
      bar: "bg-pink-400",
      iconCls: "bg-pink-500/20 text-pink-300",
      pillCls: "bg-pink-500/20 text-pink-300 border-pink-500/30",
      pillLabel: "Anniversary",
      dotCls: "bg-pink-400",
    };
  }
  if (kind === "milestone") {
    return {
      icon: Flag,
      bar: "bg-amber-400",
      iconCls: "bg-amber-500/20 text-amber-300",
      pillCls: "bg-amber-500/20 text-amber-300 border-amber-500/30",
      pillLabel: "Milestone",
      dotCls: "bg-amber-400",
    };
  }
  if (kind === "other") {
    return {
      icon: Sparkles,
      bar: "bg-emerald-400",
      iconCls: "bg-emerald-500/20 text-emerald-300",
      pillCls: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
      pillLabel: "Event",
      dotCls: "bg-emerald-400",
    };
  }
  const friendStyle = /friend|colleague|team/.test(`${ev.title} ${ev.relationship || ""}`.toLowerCase());
  const useBlue = friendStyle || idx % 3 === 1;
  return {
    icon: friendStyle ? Users : Cake,
    bar: useBlue ? "bg-sky-400" : idx % 2 === 0 ? "bg-pink-400" : "bg-violet-400",
    iconCls: useBlue
      ? "bg-sky-500/20 text-sky-300"
      : idx % 2 === 0
        ? "bg-fuchsia-500/20 text-fuchsia-300"
        : "bg-violet-500/20 text-violet-300",
    pillCls: "bg-violet-500/20 text-violet-200 border-violet-500/30",
    pillLabel: "Birthday",
    dotCls: "bg-violet-400",
  };
}

export function SpecialDatesPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => new Date());
  const [selectedDayKey, setSelectedDayKey] = useState<string>(() => toDateKey(new Date()));

  const [autoRemindersEnabled, setAutoRemindersEnabled] = useState(true);
  const [defaultReminderDays, setDefaultReminderDays] = useState<number[]>([7, 3, 1, 0]);

  const [modalOpen, setModalOpen] = useState(false);
  const [formStep, setFormStep] = useState(0);
  const [editingEvent, setEditingEvent] = useState<SpecialEvent | null>(null);

  const [title, setTitle] = useState("");
  const [eventType, setEventType] = useState("birthday");
  const [personName, setPersonName] = useState("");
  const [relationship, setRelationship] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [recurrenceRule, setRecurrenceRule] = useState<"yearly" | "once">("yearly");
  const [originalYear, setOriginalYear] = useState("");
  const [leapPolicy, setLeapPolicy] = useState<"feb28" | "mar1">("feb28");
  const [modalNotifyEnabled, setModalNotifyEnabled] = useState(true);
  const [modalReminderDays, setModalReminderDays] = useState<number[]>([7, 3, 1, 0]);
  const [notes, setNotes] = useState("");

  const { data: allEvents = [] } = useQuery({
    queryKey: ["special-events", "all"],
    queryFn: () => apiFetch<SpecialEvent[]>("/special-events"),
  });

  const filteredEvents = useMemo(() => {
    const base = Array.isArray(allEvents) ? allEvents : [];
    const sorted = [...base].sort(
      (a, b) => (a.days_remaining ?? 999) - (b.days_remaining ?? 999)
    );
    if (!filter) return sorted;
    return sorted.filter((ev) => ev.event_type === filter);
  }, [allEvents, filter]);

  const displayedEvents = showAll ? filteredEvents : filteredEvents.slice(0, 5);

  const resetForm = () => {
    setFormStep(0);
    setEditingEvent(null);
    setTitle("");
    setEventType("birthday");
    setPersonName("");
    setRelationship("");
    setEventDate("");
    setRecurrenceRule("yearly");
    setOriginalYear("");
    setLeapPolicy("feb28");
    setModalNotifyEnabled(autoRemindersEnabled);
    setModalReminderDays([...defaultReminderDays]);
    setNotes("");
  };

  const openCreateModal = (prefillDate?: string) => {
    resetForm();
    if (prefillDate) {
      setEventDate(prefillDate.slice(5)); // MM-DD
    }
    setModalOpen(true);
  };

  const openEditModal = (ev: SpecialEvent) => {
    setFormStep(0);
    setEditingEvent(ev);
    setTitle(ev.title);
    setEventType(ev.event_type);
    setPersonName(ev.person_name || "");
    setRelationship(ev.relationship || "");
    setEventDate(ev.event_date);
    setRecurrenceRule(ev.recurrence_rule === "once" ? "once" : "yearly");
    setOriginalYear(ev.original_year ? String(ev.original_year) : "");
    setLeapPolicy(ev.leap_day_policy || "feb28");
    setModalNotifyEnabled(ev.notification_enabled);
    setModalReminderDays(
      Array.isArray(ev.reminder_days) && ev.reminder_days.length > 0
        ? ev.reminder_days
        : [...defaultReminderDays]
    );
    setNotes(ev.notes || "");
    setModalOpen(true);
  };

  const invalidateSpecial = () => {
    void qc.invalidateQueries({ queryKey: ["special-events"] });
    void qc.invalidateQueries({ queryKey: ["special-events-upcoming"] });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        title,
        event_type: eventType,
        person_name: personName || null,
        relationship: relationship || null,
        event_date: eventDate,
        original_year: originalYear ? Number(originalYear) : null,
        recurrence_rule: recurrenceRule,
        reminder_days: modalNotifyEnabled ? modalReminderDays : [],
        leap_day_policy: leapPolicy,
        notification_enabled: modalNotifyEnabled,
        notes: notes || null,
      };
      if (editingEvent) {
        return apiFetch<SpecialEvent>(`/special-events/${editingEvent.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      }
      return apiFetch<SpecialEvent>("/special-events", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      setModalOpen(false);
      resetForm();
      invalidateSpecial();
    },
  });

  const toggleNotifyMutation = useMutation({
    mutationFn: (ev: SpecialEvent) =>
      apiFetch<SpecialEvent>(`/special-events/${ev.id}`, {
        method: "PATCH",
        body: JSON.stringify({ notification_enabled: !ev.notification_enabled }),
      }),
    onSuccess: invalidateSpecial,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/special-events/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setModalOpen(false);
      resetForm();
      invalidateSpecial();
    },
  });

  // Top KPI totals
  const totals = useMemo(() => {
    let birthdays = 0;
    let anniversaries = 0;
    let milestones = 0;
    for (const ev of allEvents) {
      const k = classifySpecialType(ev.event_type);
      if (k === "birthday") birthdays += 1;
      else if (k === "anniversary") anniversaries += 1;
      else if (k === "milestone") milestones += 1;
    }
    return {
      total: allEvents.length,
      birthdays,
      anniversaries,
      milestones,
    };
  }, [allEvents]);

  // Map occurrences by MM-DD and YYYY-MM-DD for calendar dots & selected month ring
  const eventsByMonthDay = useMemo(() => {
    const map: Record<string, SpecialEvent[]> = {};
    for (const ev of allEvents) {
      const mmdd = ev.next_occurrence ? ev.next_occurrence.slice(5, 10) : ev.event_date.slice(-5);
      if (!mmdd) continue;
      if (!map[mmdd]) map[mmdd] = [];
      map[mmdd].push(ev);
    }
    return map;
  }, [allEvents]);

  const monthStats = useMemo(() => {
    const monthNum = String(calendarMonth.getMonth() + 1).padStart(2, "0");
    const monthShort = calendarMonth.toLocaleDateString("en-US", { month: "short" });
    const inMonth: SpecialEvent[] = [];
    for (const ev of allEvents) {
      const mmdd = ev.next_occurrence ? ev.next_occurrence.slice(5, 10) : ev.event_date.slice(-5);
      if (mmdd.startsWith(`${monthNum}-`)) inMonth.push(ev);
    }
    const birthdays = inMonth.filter((e) => classifySpecialType(e.event_type) === "birthday").length;
    const anniversaries = inMonth.filter((e) => classifySpecialType(e.event_type) === "anniversary").length;
    const milestones = inMonth.filter((e) => classifySpecialType(e.event_type) === "milestone").length;
    const other = Math.max(0, inMonth.length - birthdays - anniversaries - milestones);
    return {
      monthShort,
      total: inMonth.length,
      birthdays,
      anniversaries,
      milestones,
      other,
    };
  }, [allEvents, calendarMonth]);

  const monthCells = useMemo(() => buildMonthCells(calendarMonth), [calendarMonth]);

  // SVG multi-segment donut arcs (circumference = 2 * pi * 14 ≈ 88)
  const donutSegments = useMemo(() => {
    const C = 88;
    const total = Math.max(1, monthStats.total);
    const items = [
      { key: "birthdays", val: monthStats.birthdays, color: "#8b5cf6" },
      { key: "anniversaries", val: monthStats.anniversaries, color: "#ec4899" },
      { key: "milestones", val: monthStats.milestones, color: "#f59e0b" },
      { key: "other", val: monthStats.other, color: "#10b981" },
    ];
    let offset = 0;
    return items.map((it) => {
      const len = monthStats.total === 0 ? 0 : (it.val / total) * C;
      const seg = { ...it, len, offset };
      offset += len;
      return seg;
    });
  }, [monthStats]);

  const toggleDefaultReminderDay = (day: number) => {
    setDefaultReminderDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => b - a)
    );
  };

  return (
    <div className="space-y-5">
      {/* Top Header Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-500/35 bg-violet-500/15 text-violet-300">
            <Gift className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Special Dates</h1>
            <p className="text-sm text-muted-foreground">
              Birthdays, anniversaries, milestones, and automatic reminders
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            aria-label="Filter special date type"
            className="h-9 w-44 rounded-xl bg-card/85 text-xs"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">All Types</option>
            <option value="birthday">Birthdays</option>
            <option value="wedding_anniversary">Wedding Anniversaries</option>
            <option value="relationship_anniversary">Relationship Anniversaries</option>
            <option value="milestone">Personal Milestones</option>
          </Select>

          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-600 to-purple-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-600/25 transition hover:brightness-110"
          >
            <Plus className="h-4 w-4" />
            Add Special Date
          </button>
        </div>
      </div>

      {/* Row 1: 4 Category KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative overflow-hidden rounded-2xl border border-border bg-card/90 p-4 shadow-sm">
          <div className="pointer-events-none absolute -bottom-4 -right-4 h-16 w-24 rounded-full bg-violet-600/20 blur-xl" />
          <div className="relative flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/35">
              <CalendarIcon className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold leading-none text-foreground">{totals.total}</p>
              <p className="mt-1 text-xs text-muted-foreground">Total Special Dates</p>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-border bg-card/90 p-4 shadow-sm">
          <div className="pointer-events-none absolute -bottom-4 -right-4 h-16 w-24 rounded-full bg-rose-600/20 blur-xl" />
          <div className="relative flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/35">
              <Gift className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold leading-none text-foreground">
                {totals.birthdays}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Birthdays</p>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-border bg-card/90 p-4 shadow-sm">
          <div className="pointer-events-none absolute -bottom-4 -right-4 h-16 w-24 rounded-full bg-amber-600/20 blur-xl" />
          <div className="relative flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-pink-500/20 text-pink-300 ring-1 ring-pink-500/35">
              <Heart className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold leading-none text-foreground">
                {totals.anniversaries}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Anniversary</p>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-border bg-card/90 p-4 shadow-sm">
          <div className="pointer-events-none absolute -bottom-4 -right-4 h-16 w-24 rounded-full bg-sky-600/20 blur-xl" />
          <div className="relative flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/35">
              <Flag className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold leading-none text-foreground">
                {totals.milestones}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Milestones</p>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Upcoming Special Dates List + Monthly Celebration Calendar */}
      <div className="grid gap-5 xl:grid-cols-[1.42fr_0.9fr]">
        {/* Left: Upcoming Special Dates Card */}
        <section className="rounded-2xl border border-border bg-card/85 p-5 shadow-lg space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Star className="h-4 w-4 text-violet-400" />
              <h2 className="text-base font-bold text-foreground">Upcoming Special Dates</h2>
            </div>

            {filteredEvents.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAll((s) => !s)}
                className="cursor-pointer text-xs font-semibold text-violet-400 hover:text-violet-300"
              >
                {showAll ? "Show Less" : `View All (${filteredEvents.length}) →`}
              </button>
            )}
          </div>

          {displayedEvents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-10 text-center text-xs text-muted-foreground">
              No special dates recorded yet. Click <strong>Add Special Date</strong> to track
              birthdays, anniversaries, and milestones.
            </div>
          ) : (
            <div className="space-y-2.5">
              {displayedEvents.map((ev, idx) => {
                const { icon: EvIcon, bar, iconCls, pillCls, pillLabel } = getSpecialVisuals(ev, idx);
                const nextOccLabel = ev.next_occurrence
                  ? new Date(`${ev.next_occurrence}T12:00:00`).toLocaleDateString("en-US", {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })
                  : ev.event_date;

                return (
                  <div
                    key={ev.id}
                    className="group relative flex flex-wrap items-center justify-between gap-3 overflow-hidden rounded-xl border border-border/80 bg-background/60 py-2.5 pl-4 pr-3 transition hover:border-violet-500/45"
                  >
                    <span className={cn("absolute bottom-1.5 left-0 top-1.5 w-1 rounded-r-full", bar)} />

                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                          iconCls
                        )}
                      >
                        <EvIcon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{ev.title}</p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {nextOccLabel}
                          {ev.turning_age ? ` · Turning ${ev.turning_age}` : ""}
                          {ev.anniversary_year ? ` · Year ${ev.anniversary_year}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={cn(
                          "hidden sm:inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold",
                          pillCls
                        )}
                      >
                        {pillLabel}
                      </span>

                      <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                        <CalendarIcon className="h-3 w-3" />
                        {ev.days_remaining === 0 ? "Today!" : `${ev.days_remaining} days left`}
                      </span>

                      <button
                        type="button"
                        onClick={() => toggleNotifyMutation.mutate(ev)}
                        aria-label={`Toggle reminder for ${ev.title}`}
                        title={ev.notification_enabled ? "Reminders enabled" : "Reminders muted"}
                        className={cn(
                          "flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-border/60 text-xs transition hover:border-violet-400/40",
                          ev.notification_enabled
                            ? "text-slate-200 hover:bg-muted"
                            : "text-muted-foreground/50 hover:bg-muted"
                        )}
                      >
                        {ev.notification_enabled ? (
                          <Bell className="h-3.5 w-3.5" />
                        ) : (
                          <BellOff className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditModal(ev)}
                        aria-label={`Edit ${ev.title}`}
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-border/60 text-muted-foreground transition hover:border-violet-400/40 hover:bg-muted hover:text-foreground"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteMutation.mutate(ev.id)}
                        aria-label={`Delete ${ev.title}`}
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-border/60 text-muted-foreground transition hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Monthly Special Dates Calendar */}
        <section className="rounded-2xl border border-border bg-card/85 p-5 shadow-lg flex flex-col justify-between">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-violet-400" />
                <h2 className="text-sm font-bold text-foreground">
                  {calendarMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
                </h2>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous calendar month"
                  onClick={() =>
                    setCalendarMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))
                  }
                  className="cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next calendar month"
                  onClick={() =>
                    setCalendarMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))
                  }
                  className="cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 text-center text-[11px] font-medium text-muted-foreground">
              {WEEKDAYS_SHORT.map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-y-1 text-center">
              {monthCells.map(({ date, inMonth }) => {
                const fullKey = toDateKey(date);
                const mmdd = fullKey.slice(5);
                const dayEvents = eventsByMonthDay[mmdd] || [];
                const isSelected = fullKey === selectedDayKey;
                const firstVisual = dayEvents[0] ? getSpecialVisuals(dayEvents[0], 0) : null;

                return (
                  <button
                    key={fullKey}
                    type="button"
                    onClick={() => {
                      setSelectedDayKey(fullKey);
                      if (dayEvents[0]) {
                        openEditModal(dayEvents[0]);
                      } else {
                        openCreateModal(fullKey);
                      }
                    }}
                    title={
                      dayEvents.length
                        ? dayEvents.map((d) => d.title).join(", ")
                        : `Add special date on ${mmdd}`
                    }
                    className="flex cursor-pointer flex-col items-center justify-center py-1"
                  >
                    <span
                      className={cn(
                        "flex h-7 w-7 items-center justify-center rounded-full text-xs font-medium transition",
                        isSelected
                          ? "bg-gradient-to-br from-indigo-500 to-violet-600 font-bold text-white shadow-sm"
                          : inMonth
                            ? "text-foreground hover:bg-muted"
                            : "text-muted-foreground/35"
                      )}
                    >
                      {date.getDate()}
                    </span>
                    <span className="mt-0.5 flex h-1.5 items-center gap-0.5">
                      {firstVisual && (
                        <span className={cn("h-1.5 w-1.5 rounded-full", firstVisual.dotCls)} />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-3 border-t border-border pt-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-violet-400" /> Birthday
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-pink-400" /> Anniversary
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" /> Milestone
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> Other Event
            </span>
          </div>
        </section>
      </div>

      {/* Row 3: Automatic Reminders + Recurrence & Management + This Month at a Glance */}
      <div className="grid gap-5 md:grid-cols-3">
        {/* Card 1: Automatic Reminders */}
        <section className="rounded-2xl border border-border bg-card/85 p-5 shadow-lg space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-violet-400" />
              <h2 className="text-sm font-bold text-foreground">Automatic Reminders</h2>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoRemindersEnabled}
              aria-label="Toggle automatic reminders"
              onClick={() => setAutoRemindersEnabled((v) => !v)}
              className={cn(
                "relative inline-flex h-5 w-9 cursor-pointer items-center rounded-full transition",
                autoRemindersEnabled ? "bg-violet-600" : "bg-muted"
              )}
            >
              <span
                className={cn(
                  "inline-block h-3.5 w-3.5 transform rounded-full bg-white transition",
                  autoRemindersEnabled ? "translate-x-4.5" : "translate-x-1"
                )}
              />
            </button>
          </div>

          <div className="space-y-2">
            {DEFAULT_REMINDER_OPTIONS.map((opt) => {
              const checked = autoRemindersEnabled && defaultReminderDays.includes(opt.days);
              return (
                <button
                  key={opt.days}
                  type="button"
                  disabled={!autoRemindersEnabled}
                  onClick={() => toggleDefaultReminderDay(opt.days)}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-border/60 bg-background/55 px-3 py-2 text-left text-xs transition hover:border-violet-500/40 disabled:opacity-45"
                >
                  <span
                    className={cn(
                      "flex h-4 w-4 items-center justify-center rounded border",
                      checked
                        ? "border-violet-500 bg-violet-600 text-white"
                        : "border-muted-foreground/40 bg-transparent"
                    )}
                  >
                    {checked && <Check className="h-3 w-3" />}
                  </span>
                  <span className="text-foreground">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Card 2: Recurrence & Management */}
        <section className="rounded-2xl border border-border bg-card/85 p-5 shadow-lg space-y-3.5">
          <div className="flex items-center gap-2">
            <RefreshCw className="h-4 w-4 text-violet-400" />
            <h2 className="text-sm font-bold text-foreground">Recurrence &amp; Management</h2>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/55 p-3">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
                  <CalendarIcon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-foreground">Yearly Recurrence</p>
                  <p className="text-[11px] text-muted-foreground">
                    All birthdays and anniversaries repeat every year.
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/55 p-3">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                  <Settings2 className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-foreground">Default Reminders</p>
                  <p className="text-[11px] text-muted-foreground">
                    {defaultReminderDays.length
                      ? defaultReminderDays
                          .map((d) => (d === 0 ? "on the day" : `${d}d`))
                          .join(", ")
                      : "Disabled for new entries"}
                    .
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </div>
          </div>
        </section>

        {/* Card 3: This Month at a Glance Donut */}
        <section className="rounded-2xl border border-border bg-card/85 p-5 shadow-lg space-y-3.5">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-violet-400" />
            <h2 className="text-sm font-bold text-foreground">This Month at a Glance</h2>
          </div>

          <div className="flex items-center gap-5 pt-1">
            <div className="relative h-28 w-28 shrink-0">
              <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="none"
                  stroke="rgba(148,163,184,0.16)"
                  strokeWidth="4.2"
                />
                {donutSegments.map(
                  (seg) =>
                    seg.len > 0 && (
                      <circle
                        key={seg.key}
                        cx="18"
                        cy="18"
                        r="14"
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="4.2"
                        strokeDasharray={`${seg.len} 88`}
                        strokeDashoffset={-seg.offset}
                      />
                    )
                )}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center leading-tight">
                <span className="text-lg font-extrabold text-foreground">{monthStats.total}</span>
                <span className="text-[10px] text-muted-foreground">Events</span>
                <span className="text-[9px] text-muted-foreground">({monthStats.monthShort})</span>
              </div>
            </div>

            <div className="flex-1 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <span className="h-2.5 w-2.5 rounded-full bg-violet-500" />
                  Birthdays
                </span>
                <span className="font-bold text-foreground">{monthStats.birthdays}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <span className="h-2.5 w-2.5 rounded-full bg-pink-500" />
                  Anniversaries
                </span>
                <span className="font-bold text-foreground">{monthStats.anniversaries}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  Milestones
                </span>
                <span className="font-bold text-foreground">{monthStats.milestones}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  Other Events
                </span>
                <span className="font-bold text-foreground">{monthStats.other}</span>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Add / Edit Special Date Dialog */}
      <Dialog
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          resetForm();
        }}
        title={editingEvent ? "Edit Special Date" : "Create Special Date"}
        description="Add a birthday, anniversary, milestone, or important event."
        steps={["Details", "Reminders", "Review"]}
        activeStep={formStep}
        onStepChange={(step) => setFormStep(step)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (formStep < 2) {
              setFormStep((s) => s + 1);
              return;
            }
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          {formStep === 0 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-200">
                    Event Title <span className="text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <Gift className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-violet-300" />
                    <Input
                      className="pl-9 h-10"
                      placeholder="Mother's Birthday"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-200">
                    Event Type <span className="text-rose-400">*</span>
                  </label>
                  <Select
                    className="h-10"
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value)}
                  >
                    <option value="birthday">Birthday</option>
                    <option value="wedding_anniversary">Wedding Anniversary</option>
                    <option value="relationship_anniversary">Relationship Anniversary</option>
                    <option value="milestone">Personal Milestone</option>
                    <option value="medical">Medical Appointment</option>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-200">
                    Date <span className="text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <CalendarIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300" />
                    <Input
                      className="pl-9 h-10"
                      placeholder="03-12 or 1972-03-12"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-200">
                    Repeat
                  </label>
                  <div className="relative">
                    <Repeat className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300" />
                    <Select
                      className="pl-9 h-10"
                      value={recurrenceRule}
                      onChange={(e) => setRecurrenceRule(e.target.value as "yearly" | "once")}
                    >
                      <option value="yearly">Yearly</option>
                      <option value="once">One-time</option>
                    </Select>
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-200">Notes</label>
                <div className="relative">
                  <FileText className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-300" />
                  <Textarea
                    className="pl-9 min-h-[96px]"
                    placeholder="Optional notes..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </div>
            </>
          )}

          {formStep === 1 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-200">Person</label>
                  <Input
                    className="h-10"
                    placeholder="e.g., Amma"
                    value={personName}
                    onChange={(e) => setPersonName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-200">
                    Relationship
                  </label>
                  <Input
                    className="h-10"
                    placeholder="e.g., Mother, Friend"
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-200">
                    Original Year (optional)
                  </label>
                  <Input
                    className="h-10"
                    type="number"
                    min={1900}
                    max={2100}
                    placeholder="1972"
                    value={originalYear}
                    onChange={(e) => setOriginalYear(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-200">
                    Feb 29 Policy
                  </label>
                  <Select
                    className="h-10"
                    value={leapPolicy}
                    onChange={(e) => setLeapPolicy(e.target.value as "feb28" | "mar1")}
                  >
                    <option value="feb28">Celebrate Feb 28</option>
                    <option value="mar1">Celebrate Mar 1</option>
                  </Select>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">
                    Automatic Reminders
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={modalNotifyEnabled}
                    onClick={() => setModalNotifyEnabled((v) => !v)}
                    className={cn(
                      "relative h-5 w-9 rounded-full transition cursor-pointer",
                      modalNotifyEnabled ? "bg-violet-500" : "bg-white/15"
                    )}
                  >
                    <span
                      className={cn(
                        "absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white transition-transform",
                        modalNotifyEnabled ? "translate-x-4" : "translate-x-0"
                      )}
                    />
                  </button>
                </div>

                {modalNotifyEnabled && (
                  <div className="grid grid-cols-2 gap-2">
                    {DEFAULT_REMINDER_OPTIONS.map((opt) => {
                      const active = modalReminderDays.includes(opt.days);
                      return (
                        <button
                          key={opt.days}
                          type="button"
                          onClick={() =>
                            setModalReminderDays((prev) =>
                              prev.includes(opt.days)
                                ? prev.filter((d) => d !== opt.days)
                                : [...prev, opt.days]
                            )
                          }
                          className={cn(
                            "flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition cursor-pointer",
                            active
                              ? "border-violet-400/50 bg-violet-500/20 text-white"
                              : "border-white/10 bg-white/[0.02] text-slate-400 hover:text-slate-200"
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-4 w-4 items-center justify-center rounded border text-[10px]",
                              active
                                ? "border-violet-400 bg-violet-500 text-white"
                                : "border-white/25"
                            )}
                          >
                            {active && <Check className="h-3 w-3" />}
                          </span>
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {formStep === 2 && (
            <div className="rounded-xl border border-white/12 bg-white/[0.04] p-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-xs uppercase tracking-wider text-slate-400">Event</span>
                <span className="font-semibold text-white">{title || "Untitled Special Date"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Type</span>
                <span className="text-xs font-medium capitalize text-violet-200">
                  {eventType.replace("_", " ")}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Date & Repeat</span>
                <span className="text-xs font-medium text-slate-200">
                  {eventDate || "Not set"} · {recurrenceRule === "yearly" ? "Yearly" : "One-time"}
                </span>
              </div>
              {(personName || relationship) && (
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Person</span>
                  <span className="text-xs text-slate-200">
                    {[personName, relationship].filter(Boolean).join(" · ")}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Reminders</span>
                <span className="text-xs text-emerald-300">
                  {modalNotifyEnabled
                    ? modalReminderDays.length > 0
                      ? `${modalReminderDays.map((d) => (d === 0 ? "On day" : `${d}d`)).join(", ")}`
                      : "Enabled"
                    : "Muted"}
                </span>
              </div>
              {notes && (
                <div className="pt-2 border-t border-white/10 text-xs text-slate-300">
                  {notes}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/10">
            <div className="flex items-center gap-2">
              {formStep === 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  className="border-white/15 bg-white/[0.04] hover:bg-white/10"
                  onClick={() => {
                    setModalOpen(false);
                    resetForm();
                  }}
                >
                  Cancel
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  className="border-white/15 bg-white/[0.04] hover:bg-white/10"
                  onClick={() => setFormStep((s) => Math.max(0, s - 1))}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </Button>
              )}

              {editingEvent && formStep === 2 && (
                <Button
                  type="button"
                  variant="destructive"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate(editingEvent.id)}
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </Button>
              )}
            </div>

            {formStep < 2 ? (
              <Button
                type="submit"
                className="bg-gradient-to-r from-violet-600 to-indigo-500 text-white shadow-[0_8px_24px_-4px_rgba(124,58,237,0.65)] hover:from-violet-500 hover:to-indigo-400"
              >
                <Check className="h-3.5 w-3.5" />
                Next
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button
                type="submit"
                disabled={saveMutation.isPending}
                className="bg-gradient-to-r from-violet-600 to-indigo-500 text-white shadow-[0_8px_24px_-4px_rgba(124,58,237,0.65)] hover:from-violet-500 hover:to-indigo-400"
              >
                <Check className="h-3.5 w-3.5" />
                Save Special Date
              </Button>
            )}
          </div>
        </form>
      </Dialog>
    </div>
  );
}
