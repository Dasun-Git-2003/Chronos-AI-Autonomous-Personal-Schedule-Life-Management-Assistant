import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  FileText,
  Flame,
  Plus,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/services/api";
import type { Goal } from "@/types";

export function GoalsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "active" | "completed">("all");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [targetDate, setTargetDate] = useState("");

  const { data: goals = [] } = useQuery({
    queryKey: ["goals"],
    queryFn: () => apiFetch<Goal[]>("/goals"),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<Goal>("/goals", {
        method: "POST",
        body: JSON.stringify({
          title,
          description: description || null,
          target_date: targetDate || null,
          progress: 0,
        }),
      }),
    onSuccess: () => {
      setOpen(false);
      setTitle("");
      setDescription("");
      setTargetDate("");
      void qc.invalidateQueries({ queryKey: ["goals"] });
    },
  });

  const progressMutation = useMutation({
    mutationFn: ({ id, progress }: { id: string; progress: number }) =>
      apiFetch(`/goals/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          progress: Math.min(100, progress),
          status: progress >= 100 ? "completed" : "active",
        }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["goals"] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/goals/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["goals"] }),
  });

  const stats = useMemo(() => {
    const completed = goals.filter((g) => g.status === "completed" || g.progress >= 100).length;
    const active = goals.length - completed;
    const avg =
      goals.length > 0
        ? Math.round(goals.reduce((sum, g) => sum + (g.progress || 0), 0) / goals.length)
        : 0;
    return { total: goals.length, active, completed, avg };
  }, [goals]);

  const filteredGoals = useMemo(() => {
    if (filter === "completed") {
      return goals.filter((g) => g.status === "completed" || g.progress >= 100);
    }
    if (filter === "active") {
      return goals.filter((g) => g.status !== "completed" && g.progress < 100);
    }
    return goals;
  }, [goals, filter]);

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
            <Target className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Personal Goals</h1>
            <p className="text-sm text-muted-foreground">
              Track long-term milestones, momentum, and weekly progress
            </p>
          </div>
        </div>
        <Button
          onClick={() => setOpen(true)}
          className="h-10 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 text-white shadow-[0_8px_24px_-4px_rgba(124,58,237,0.6)] hover:from-violet-500 hover:to-indigo-400"
        >
          <Plus className="h-4 w-4" />
          New Goal
        </Button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Total Goals",
            value: stats.total,
            icon: Target,
            ring: "border-indigo-500/35 bg-indigo-500/15 text-indigo-300",
          },
          {
            label: "In Progress",
            value: stats.active,
            icon: Flame,
            ring: "border-amber-500/35 bg-amber-500/15 text-amber-300",
          },
          {
            label: "Completed",
            value: stats.completed,
            icon: Award,
            ring: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
          },
          {
            label: "Average Progress",
            value: `${stats.avg}%`,
            icon: TrendingUp,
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

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "all", label: `All Goals (${goals.length})` },
            { id: "active", label: `Active (${stats.active})` },
            { id: "completed", label: `Completed (${stats.completed})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={cn(
              "cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-medium transition",
              filter === tab.id
                ? "border-violet-400/50 bg-gradient-to-r from-violet-600 to-indigo-500 text-white shadow-[0_6px_18px_-4px_rgba(124,58,237,0.55)]"
                : "border-white/10 bg-[#0f1123]/90 text-slate-300 hover:text-white"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Goals Grid */}
      {filteredGoals.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#0f1123]/90 p-10 text-center space-y-2">
          <Target className="mx-auto h-9 w-9 text-violet-300/70" />
          <p className="text-sm font-medium text-white">No goals yet</p>
          <p className="text-xs text-slate-400">
            Create a personal milestone to align daily scheduling around what matters most.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredGoals.map((g) => {
            const done = g.status === "completed" || g.progress >= 100;
            return (
              <div
                key={g.id}
                className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0f1123]/90 p-5 shadow-lg transition hover:border-violet-400/40 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
                        done
                          ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                          : "border-violet-400/35 bg-violet-500/15 text-violet-300"
                      )}
                    >
                      {done ? <CheckCircle2 className="h-5 w-5" /> : <Target className="h-5 w-5" />}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-white truncate">{g.title}</h3>
                      {g.target_date && (
                        <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-slate-400">
                          <CalendarIcon className="h-3 w-3 text-violet-300" />
                          Target: {g.target_date}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize",
                        done
                          ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                          : "border-violet-400/35 bg-violet-500/15 text-violet-200"
                      )}
                    >
                      {g.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteMutation.mutate(g.id)}
                      aria-label={`Delete ${g.title}`}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {g.description && (
                  <p className="text-xs leading-relaxed text-slate-300">{g.description}</p>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Progress</span>
                    <span className="font-semibold text-white">{g.progress}%</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-300",
                        done
                          ? "bg-gradient-to-r from-emerald-500 to-teal-400"
                          : "bg-gradient-to-r from-violet-600 via-indigo-500 to-fuchsia-500"
                      )}
                      style={{ width: `${Math.min(100, g.progress)}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={g.progress >= 100 || progressMutation.isPending}
                    onClick={() => progressMutation.mutate({ id: g.id, progress: g.progress + 10 })}
                    className="border-white/15 bg-white/[0.04] text-xs hover:bg-white/10"
                  >
                    +10% Progress
                  </Button>
                  {g.progress < 100 && (
                    <Button
                      size="sm"
                      disabled={progressMutation.isPending}
                      onClick={() => progressMutation.mutate({ id: g.id, progress: 100 })}
                      className="bg-gradient-to-r from-violet-600 to-indigo-500 text-xs text-white"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Mark Complete
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Personal Goal Modal */}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Create Personal Goal"
        description="Define a clear milestone and target date to keep your daily schedule aligned."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-200">
              Goal Title <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <Target className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-violet-300" />
              <Input
                className="pl-9 h-10"
                placeholder="Goal title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-200">Description</label>
            <div className="relative">
              <FileText className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-300" />
              <Textarea
                className="pl-9"
                placeholder="Why this matters..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-200">Target Date</label>
            <div className="relative">
              <CalendarIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300" />
              <Input
                type="date"
                className="pl-9 h-10 [color-scheme:dark]"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
            <Button
              type="button"
              variant="outline"
              className="border-white/15 bg-white/[0.04]"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={createMutation.isPending}
              className="bg-gradient-to-r from-violet-600 to-indigo-500 text-white shadow-[0_8px_24px_-4px_rgba(124,58,237,0.6)]"
            >
              <Check className="h-3.5 w-3.5" />
              Save Goal
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
