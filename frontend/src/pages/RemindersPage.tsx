import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { cn, formatDateShort, formatTimeShort } from "@/lib/utils";
import { apiFetch } from "@/services/api";
import type { Reminder } from "@/types";

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  priority: string;
  is_read: boolean;
  created_at: string;
}

function ChannelIcon({ channel }: { channel: string }) {
  if (channel === "email") return <Mail className="h-3.5 w-3.5 text-cyan-300" />;
  return <Bell className="h-3.5 w-3.5 text-violet-300" />;
}

export function RemindersPage() {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [channel, setChannel] = useState<"in_app" | "email">("in_app");
  const [reminderTime, setReminderTime] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "sent">("all");

  const { data: reminders = [] } = useQuery({
    queryKey: ["reminders"],
    queryFn: () => apiFetch<Reminder[]>("/reminders"),
  });

  const { data: notifications = [] } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => apiFetch<NotificationItem[]>("/notifications"),
  });

  const syncMutation = useMutation({
    mutationFn: () => apiFetch("/reminders/sync-due", { method: "POST" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["reminders"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch("/reminders", {
        method: "POST",
        body: JSON.stringify({
          title,
          notification_channel: channel,
          reminder_time: new Date(reminderTime).toISOString(),
        }),
      }),
    onSuccess: () => {
      setTitle("");
      setReminderTime("");
      void qc.invalidateQueries({ queryKey: ["reminders"] });
    },
  });

  const readMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/notifications/${id}/read`, { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/reminders/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["reminders"] }),
  });

  const stats = useMemo(() => {
    const sent = reminders.filter((r) => r.status === "sent").length;
    const pending = reminders.length - sent;
    const unread = notifications.filter((n) => !n.is_read).length;
    return {
      total: reminders.length,
      pending,
      sent,
      unread,
    };
  }, [reminders, notifications]);

  const filteredReminders = useMemo(() => {
    if (statusFilter === "sent") return reminders.filter((r) => r.status === "sent");
    if (statusFilter === "pending") return reminders.filter((r) => r.status !== "sent");
    return reminders;
  }, [reminders, statusFilter]);

  return (
    <div className="relative space-y-6 pb-6">
      {/* Subtle Top-Right Aurora Wave */}
      <div className="pointer-events-none absolute -top-10 -right-8 h-44 w-96 overflow-hidden opacity-60" aria-hidden="true">
        <div className="absolute right-6 top-2 h-32 w-64 rounded-full bg-violet-600/25 blur-3xl" />
        <svg viewBox="0 0 400 140" className="h-full w-full" fill="none">
          <path
            d="M40 120 C 130 60, 210 130, 310 55 C 350 28, 380 20, 400 22"
            stroke="rgba(139,92,246,0.55)"
            strokeWidth="2.5"
          />
        </svg>
      </div>

      {/* Header */}
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-violet-400/35 bg-gradient-to-br from-violet-600/35 to-indigo-600/25 text-violet-200 shadow-[0_0_24px_rgba(124,58,237,0.35)]">
            <BellRing className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Reminders &amp; Notifications
            </h1>
            <p className="text-sm text-muted-foreground">
              Proactive alerts across In-App and Email with duplicate protection
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          disabled={syncMutation.isPending}
          onClick={() => syncMutation.mutate()}
          className="h-10 rounded-xl border-white/15 bg-[#121428]/90 text-slate-200 hover:bg-white/10"
        >
          <RefreshCw className={cn("h-4 w-4 text-violet-300", syncMutation.isPending && "animate-spin")} />
          Check Due Reminders
        </Button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Total Scheduled",
            value: stats.total,
            icon: Bell,
            ring: "border-indigo-500/35 bg-indigo-500/15 text-indigo-300",
          },
          {
            label: "Upcoming Queue",
            value: stats.pending,
            icon: Clock,
            ring: "border-amber-500/35 bg-amber-500/15 text-amber-300",
          },
          {
            label: "Delivered",
            value: stats.sent,
            icon: CheckCircle2,
            ring: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
          },
          {
            label: "Unread Alerts",
            value: stats.unread,
            icon: MessageSquare,
            ring: "border-violet-500/35 bg-violet-500/15 text-violet-300",
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0f1123]/90 p-4 shadow-lg"
            >
              <div className="pointer-events-none absolute -bottom-4 -right-4 h-16 w-24 rounded-full bg-violet-600/20 blur-xl" />
              <div className="relative flex items-center gap-3.5">
                <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full border", kpi.ring)}>
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-2xl font-bold text-white">{kpi.value}</p>
                  <p className="text-xs text-slate-400">{kpi.label}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Add Custom Reminder */}
      <section className="rounded-2xl border border-white/10 bg-[#0f1123]/90 p-5 shadow-xl">
        <div className="mb-3.5 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-violet-300" />
          <h2 className="text-sm font-semibold text-white">Add Custom Reminder</h2>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (title && reminderTime) createMutation.mutate();
          }}
          className="grid gap-3 sm:grid-cols-12"
        >
          <div className="sm:col-span-5">
            <Input
              className="h-10"
              placeholder="Reminder title..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="sm:col-span-4">
            <Input
              type="datetime-local"
              className="h-10 [color-scheme:dark]"
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
              required
            />
          </div>
          <div className="sm:col-span-3 flex gap-2">
            <Select
              className="h-10"
              value={channel}
              onChange={(e) => setChannel(e.target.value as "in_app" | "email")}
            >
              <option value="in_app">In-App</option>
              <option value="email">Email</option>
            </Select>
            <Button
              type="submit"
              disabled={createMutation.isPending}
              aria-label="Create reminder"
              className="h-10 shrink-0 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 text-white shadow-[0_8px_20px_-4px_rgba(124,58,237,0.6)]"
            >
              <Plus className="h-4 w-4" />
              Add
            </Button>
          </div>
        </form>
      </section>

      {/* Split 2-Column Bento Lists */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left: Scheduled Reminders */}
        <section className="rounded-2xl border border-white/10 bg-[#0f1123]/90 p-5 shadow-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-400/35 bg-violet-500/15 text-violet-300">
                <Bell className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-white">Scheduled Reminders</h2>
                <p className="text-xs text-slate-400">{reminders.length} tracked</p>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1 text-[11px]">
              {(["all", "pending", "sent"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setStatusFilter(f)}
                  className={cn(
                    "cursor-pointer rounded-lg px-2.5 py-1 capitalize transition",
                    statusFilter === f
                      ? "bg-violet-600 text-white"
                      : "text-slate-400 hover:text-white"
                  )}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {filteredReminders.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400">
              No reminders in this filter.
            </p>
          ) : (
            <div className="space-y-2.5">
              {filteredReminders.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#151833]/85 px-4 py-3 text-sm transition hover:border-violet-400/35"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04]">
                      <ChannelIcon channel={r.notification_channel} />
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium text-white truncate">{r.title}</p>
                      <p className="text-xs text-slate-400">
                        {formatDateShort(r.reminder_time)} {formatTimeShort(r.reminder_time)} ·{" "}
                        <span className="capitalize">{r.notification_channel.replace("_", " ")}</span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize",
                        r.status === "sent"
                          ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                          : "border-amber-500/35 bg-amber-500/15 text-amber-300"
                      )}
                    >
                      {r.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteMutation.mutate(r.id)}
                      aria-label="Delete reminder"
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right: In-App Notification Feed */}
        <section className="rounded-2xl border border-white/10 bg-[#0f1123]/90 p-5 shadow-xl space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-400/35 bg-indigo-500/15 text-indigo-300">
              <MessageSquare className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-white">In-App Notification Feed</h2>
              <p className="text-xs text-slate-400">{stats.unread} unread</p>
            </div>
          </div>

          {notifications.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400">
              Your notification inbox is clean.
            </p>
          ) : (
            <div className="space-y-2.5">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm transition",
                    n.is_read
                      ? "border-white/10 bg-[#14162c]/60 opacity-75"
                      : "border-violet-400/40 bg-violet-500/10 shadow-[0_0_20px_rgba(124,58,237,0.18)]"
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {!n.is_read && <span className="h-2 w-2 rounded-full bg-violet-400" />}
                      <p className="font-medium text-white truncate">{n.title}</p>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-300/90">{n.message}</p>
                  </div>
                  {!n.is_read && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => readMutation.mutate(n.id)}
                      className="shrink-0 border-violet-400/40 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
