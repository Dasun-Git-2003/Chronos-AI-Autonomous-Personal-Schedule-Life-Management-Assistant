import React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Link2,
  Mail,
  Shield,
  Target,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/services/api";
import type { AdminAnalytics } from "@/types";

const PIE_COLORS = ["#8b5cf6", "#ec4899", "#22c55e", "#38bdf8", "#f59e0b"];

export function AdminAnalyticsPage() {
  const { data: analytics, isLoading } = useQuery({
    queryKey: ["admin", "analytics"],
    queryFn: () => apiFetch<AdminAnalytics>("/admin/analytics"),
  });

  return (
    <div className="relative space-y-6 pb-6">
      {/* Subtle Top-Right Aurora Wave */}
      <div className="pointer-events-none absolute -top-10 -right-8 h-44 w-96 overflow-hidden opacity-60" aria-hidden="true">
        <div className="absolute right-6 top-2 h-32 w-64 rounded-full bg-indigo-600/25 blur-3xl" />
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
            <BarChart3 className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Platform Analytics
            </h1>
            <p className="text-sm text-muted-foreground">
              Global adoption, task execution velocity, module usage, and top workspace accounts
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-2 self-start rounded-xl border border-violet-400/35 bg-violet-500/15 px-3.5 py-2 text-xs font-semibold text-violet-200">
          <Shield className="h-3.5 w-3.5 text-violet-300" />
          System Telemetry
        </span>
      </div>

      {isLoading || !analytics ? (
        <div className="rounded-2xl border border-white/10 bg-[#0f1123]/90 p-10 text-center text-sm text-slate-400">
          Loading platform analytics...
        </div>
      ) : (
        <>
          {/* KPI Row */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: "Registered Users",
                value: analytics.total_users,
                sub: `${analytics.active_users} active · ${analytics.admin_users} admins`,
                icon: Users,
                ring: "border-indigo-500/35 bg-indigo-500/15 text-indigo-300",
              },
              {
                label: "Total Tasks",
                value: analytics.total_tasks,
                sub: `${analytics.task_completion_rate}% completion rate`,
                icon: CheckCircle2,
                ring: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
              },
              {
                label: "Goals Tracked",
                value: analytics.total_goals,
                sub: `${analytics.completed_goals} completed · ${analytics.total_special_events} dates`,
                icon: Target,
                ring: "border-violet-500/35 bg-violet-500/15 text-violet-300",
              },
              {
                label: "Emails & Integrations",
                value: analytics.total_emails_sent,
                sub: `${analytics.connected_google_accounts} Google OAuth linked`,
                icon: Mail,
                ring: "border-fuchsia-500/35 bg-fuchsia-500/15 text-fuchsia-300",
              },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={kpi.label}
                  className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0f1123]/90 p-4 shadow-lg"
                >
                  <div className="pointer-events-none absolute -bottom-4 -right-4 h-16 w-24 rounded-full bg-violet-600/20 blur-xl" />
                  <div className="relative flex items-start gap-3.5">
                    <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full border", kpi.ring)}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-2xl font-bold text-white">{kpi.value}</p>
                      <p className="text-xs font-medium text-slate-300">{kpi.label}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">{kpi.sub}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Module Adoption Bar Chart */}
            <section className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#0f1123]/90 p-5 shadow-xl">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Activity className="h-4 w-4 text-violet-300" />
                  <div>
                    <h2 className="text-base font-semibold text-white">Module Usage Across Platform</h2>
                    <p className="text-xs text-slate-400">
                      Aggregated records created across core Chronos AI workflows
                    </p>
                  </div>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.activity_by_domain}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                    <XAxis dataKey="domain" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#14162c",
                        borderColor: "rgba(139,92,246,0.35)",
                        borderRadius: "12px",
                        color: "#fff",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="count" radius={[8, 8, 0, 0]} fill="#8b5cf6" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Task Status Distribution */}
            <section className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0f1123]/90 p-5 shadow-xl flex flex-col justify-between">
              <div className="mb-2 flex items-center gap-2.5">
                <Link2 className="h-4 w-4 text-violet-300" />
                <div>
                  <h2 className="text-base font-semibold text-white">Task Status Distribution</h2>
                  <p className="text-xs text-slate-400">
                    {analytics.completed_tasks} completed · {analytics.overdue_tasks} overdue
                  </p>
                </div>
              </div>

              {analytics.tasks_by_status.length === 0 ? (
                <div className="flex flex-1 items-center justify-center text-xs text-slate-400">
                  No tasks recorded yet across users.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-3">
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={analytics.tasks_by_status}
                          dataKey="count"
                          nameKey="domain"
                          innerRadius={45}
                          outerRadius={72}
                          paddingAngle={3}
                        >
                          {analytics.tasks_by_status.map((entry, idx) => (
                            <Cell key={entry.domain} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#14162c",
                            borderColor: "rgba(139,92,246,0.35)",
                            borderRadius: "10px",
                            color: "#fff",
                            fontSize: "12px",
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-2">
                    {analytics.tasks_by_status.map((item, idx) => (
                      <div key={item.domain} className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 text-slate-300">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                          />
                          {item.domain}
                        </span>
                        <span className="font-semibold text-white">{item.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Top Active Users Leaderboard */}
          <section className="rounded-2xl border border-white/10 bg-[#0f1123]/90 p-5 shadow-xl">
            <div className="mb-4">
              <h2 className="text-base font-semibold text-white">Most Active Users</h2>
              <p className="text-xs text-slate-400">
                Top workspaces ranked by scheduled tasks and completion rate
              </p>
            </div>
            <div className="space-y-3">
              {analytics.top_users.map((u) => (
                <div
                  key={u.id}
                  className="flex flex-col gap-2 rounded-xl border border-white/10 bg-[#151833]/80 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white truncate">{u.full_name}</span>
                      <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] uppercase text-slate-300">
                        {u.role}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate">{u.email}</p>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right text-xs">
                      <p className="font-semibold text-white">
                        {u.completed_tasks_count} / {u.tasks_count} tasks
                      </p>
                      <p className="text-[11px] text-violet-300">{u.completion_rate}% completion</p>
                    </div>
                    <div className="h-2 w-28 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-400"
                        style={{ width: `${Math.min(100, u.completion_rate)}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
