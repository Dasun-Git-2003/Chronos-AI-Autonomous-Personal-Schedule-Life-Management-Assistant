import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Brain,
  Cpu,
  Plus,
  Repeat,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/services/api";
import type { UserMemory } from "@/types";

const MEMORY_META: Record<string, { label: string; badgeCls: string; icon: React.ComponentType<{ className?: string }> }> = {
  preference: {
    label: "Preference",
    badgeCls: "border-violet-400/35 bg-violet-500/15 text-violet-200",
    icon: Sparkles,
  },
  routine: {
    label: "Routine",
    badgeCls: "border-cyan-400/35 bg-cyan-500/15 text-cyan-200",
    icon: Repeat,
  },
  goal: {
    label: "Personal Goal",
    badgeCls: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
    icon: Target,
  },
  productivity: {
    label: "Productivity",
    badgeCls: "border-amber-400/35 bg-amber-500/15 text-amber-200",
    icon: Zap,
  },
};

export function MemoryPage() {
  const qc = useQueryClient();
  const [memoryType, setMemoryType] = useState("preference");
  const [memoryKey, setMemoryKey] = useState("");
  const [memoryValue, setMemoryValue] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [error, setError] = useState<string | null>(null);

  const { data: memories = [] } = useQuery({
    queryKey: ["memories"],
    queryFn: () => apiFetch<UserMemory[]>("/memories"),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<UserMemory>("/memories", {
        method: "POST",
        body: JSON.stringify({
          memory_type: memoryType,
          memory_key: memoryKey,
          memory_value: memoryValue,
          source: "manual",
        }),
      }),
    onSuccess: () => {
      setError(null);
      setMemoryKey("");
      setMemoryValue("");
      void qc.invalidateQueries({ queryKey: ["memories"] });
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Failed to save memory"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/memories/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["memories"] }),
  });

  const stats = useMemo(() => {
    const prefs = memories.filter((m) => m.memory_type === "preference").length;
    const routines = memories.filter((m) => m.memory_type === "routine").length;
    const avgConf =
      memories.length > 0
        ? Math.round((memories.reduce((sum, m) => sum + (m.confidence || 0), 0) / memories.length) * 100)
        : 0;
    return { total: memories.length, prefs, routines, avgConf };
  }, [memories]);

  const filteredMemories = useMemo(() => {
    if (!typeFilter) return memories;
    return memories.filter((m) => m.memory_type === typeFilter);
  }, [memories, typeFilter]);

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
            <Brain className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Persistent Memory</h1>
            <p className="text-sm text-muted-foreground">
              Long-term personal preferences and routines (credentials are strictly excluded)
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-2 self-start rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          PII &amp; Secret Guard Active
        </span>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Stored Memories",
            value: stats.total,
            icon: Brain,
            ring: "border-indigo-500/35 bg-indigo-500/15 text-indigo-300",
          },
          {
            label: "Preferences",
            value: stats.prefs,
            icon: Sparkles,
            ring: "border-violet-500/35 bg-violet-500/15 text-violet-300",
          },
          {
            label: "Routines",
            value: stats.routines,
            icon: Repeat,
            ring: "border-cyan-500/35 bg-cyan-500/15 text-cyan-300",
          },
          {
            label: "Avg Confidence",
            value: `${stats.avgConf}%`,
            icon: Cpu,
            ring: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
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

      {/* Store New Memory Form Card */}
      <section className="rounded-2xl border border-white/10 bg-[#0f1123]/90 p-5 shadow-xl space-y-3.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-violet-300" />
          <h2 className="text-sm font-semibold text-white">Store New Memory</h2>
        </div>

        {error && (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-300">
            {error}
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (memoryKey && memoryValue) createMutation.mutate();
          }}
          className="grid gap-3 sm:grid-cols-12"
        >
          <div className="sm:col-span-3">
            <Select
              className="h-10"
              value={memoryType}
              onChange={(e) => setMemoryType(e.target.value)}
            >
              <option value="preference">Preference</option>
              <option value="routine">Routine</option>
              <option value="goal">Personal Goal</option>
              <option value="productivity">Productivity</option>
            </Select>
          </div>
          <div className="sm:col-span-3">
            <Input
              className="h-10"
              placeholder="Key (e.g. study_time)"
              value={memoryKey}
              onChange={(e) => setMemoryKey(e.target.value)}
              required
            />
          </div>
          <div className="sm:col-span-4">
            <Input
              className="h-10"
              placeholder="Value (e.g. Prefers studying after 8 PM)"
              value={memoryValue}
              onChange={(e) => setMemoryValue(e.target.value)}
              required
            />
          </div>
          <div className="sm:col-span-2">
            <Button
              type="submit"
              disabled={createMutation.isPending}
              className="h-10 w-full rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 text-white shadow-[0_8px_20px_-4px_rgba(124,58,237,0.6)]"
            >
              <Plus className="h-4 w-4" />
              Save Memory
            </Button>
          </div>
        </form>
      </section>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTypeFilter("")}
          className={cn(
            "cursor-pointer rounded-xl border px-3.5 py-1.5 text-xs font-medium transition",
            typeFilter === ""
              ? "border-violet-400/50 bg-gradient-to-r from-violet-600 to-indigo-500 text-white"
              : "border-white/10 bg-[#0f1123]/90 text-slate-300 hover:text-white"
          )}
        >
          All ({memories.length})
        </button>
        {Object.entries(MEMORY_META).map(([key, meta]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTypeFilter(key)}
            className={cn(
              "cursor-pointer rounded-xl border px-3.5 py-1.5 text-xs font-medium transition",
              typeFilter === key
                ? "border-violet-400/50 bg-gradient-to-r from-violet-600 to-indigo-500 text-white"
                : "border-white/10 bg-[#0f1123]/90 text-slate-300 hover:text-white"
            )}
          >
            {meta.label}
          </button>
        ))}
      </div>

      {/* Memories Grid */}
      {filteredMemories.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#0f1123]/90 p-10 text-center space-y-2">
          <Brain className="mx-auto h-9 w-9 text-violet-300/70" />
          <p className="text-sm font-medium text-white">No memories recorded yet</p>
          <p className="text-xs text-slate-400">
            Add preferences or routines above so Chronos AI personalizes your schedule automatically.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredMemories.map((m) => {
            const meta = MEMORY_META[m.memory_type] || MEMORY_META.preference;
            const Icon = meta.icon;
            const pct = Math.round(m.confidence * 100);
            return (
              <div
                key={m.id}
                className="rounded-2xl border border-white/10 bg-[#0f1123]/90 p-5 shadow-lg transition hover:border-violet-400/35 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border", meta.badgeCls)}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{m.memory_key}</p>
                      <p className="text-xs text-slate-400 capitalize">
                        {meta.label} · {m.source}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-full border border-white/15 bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-semibold text-violet-200">
                      {pct}%
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteMutation.mutate(m.id)}
                      aria-label={`Delete ${m.memory_key}`}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-slate-200 leading-relaxed">{m.memory_value}</p>

                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-400"
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
