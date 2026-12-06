import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserCog,
  UserX,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { cn, formatDateShort } from "@/lib/utils";
import { apiFetch } from "@/services/api";
import type { AdminUserRow } from "@/types";

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const qc = useQueryClient();

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<AdminUserRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { data: users = [], isLoading } = useQuery({
    queryKey: ["admin", "users", search, roleFilter, statusFilter],
    queryFn: () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (roleFilter) params.set("role", roleFilter);
      if (statusFilter) params.set("status_filter", statusFilter);
      const qs = params.toString();
      return apiFetch<AdminUserRow[]>(`/admin/users${qs ? `?${qs}` : ""}`);
    },
  });

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3500);
  };

  const updateUserMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: { role?: "user" | "admin"; is_active?: boolean };
    }) =>
      apiFetch<AdminUserRow>(`/admin/users/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: ["admin"] });
      showNotice(`Updated ${updated.full_name} (${updated.role}, ${updated.is_active ? "Active" : "Suspended"})`);
    },
    onError: (err) => {
      showNotice(err instanceof Error ? err.message : "Failed to update user");
    },
  });

  const deleteUserMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/admin/users/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setConfirmDelete(null);
      void qc.invalidateQueries({ queryKey: ["admin"] });
      showNotice("User account and workspace data removed.");
    },
    onError: (err) => {
      showNotice(err instanceof Error ? err.message : "Failed to delete user");
    },
  });

  const stats = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => u.is_active).length;
    const admins = users.filter((u) => u.role === "admin").length;
    const suspended = total - active;
    return { total, active, admins, suspended };
  }, [users]);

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
          <path
            d="M70 135 C 165 80, 235 140, 335 72"
            stroke="rgba(192,132,252,0.4)"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      {/* Header */}
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-violet-400/35 bg-gradient-to-br from-violet-600/35 to-indigo-600/25 text-violet-200 shadow-[0_0_24px_rgba(124,58,237,0.35)]">
            <UserCog className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              User Management
            </h1>
            <p className="text-sm text-muted-foreground">
              Manage platform accounts, roles, access status, and workspace footprint
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-2 self-start rounded-xl border border-violet-400/35 bg-violet-500/15 px-3.5 py-2 text-xs font-semibold text-violet-200">
          <Shield className="h-3.5 w-3.5 text-violet-300" />
          Admin Console
        </span>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Total Users",
            value: stats.total,
            icon: Users,
            ring: "border-indigo-500/35 bg-indigo-500/15 text-indigo-300",
          },
          {
            label: "Active Accounts",
            value: stats.active,
            icon: UserCheck,
            ring: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
          },
          {
            label: "Administrators",
            value: stats.admins,
            icon: Shield,
            ring: "border-violet-500/35 bg-violet-500/15 text-violet-300",
          },
          {
            label: "Suspended",
            value: stats.suspended,
            icon: UserX,
            ring: "border-rose-500/35 bg-rose-500/15 text-rose-300",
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

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-violet-400/35 bg-violet-500/15 px-4 py-2.5 text-xs font-medium text-violet-100">
          <CheckCircle2 className="h-4 w-4 text-emerald-300" />
          {notice}
        </div>
      )}

      {/* Search & Filters Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-[#0f1123]/90 p-4 shadow-lg">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            className="pl-9 h-10"
            placeholder="Search users by name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select
          aria-label="Filter by role"
          className="h-10 w-40"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <option value="">All Roles</option>
          <option value="user">Standard Users</option>
          <option value="admin">Admins</option>
        </Select>
        <Select
          aria-label="Filter by status"
          className="h-10 w-40"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Suspended</option>
        </Select>
      </div>

      {/* Users Table Card */}
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#0f1123]/90 shadow-xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-white">Registered Accounts</h2>
            <p className="text-xs text-slate-400">
              {users.length} account{users.length === 1 ? "" : "s"} matching filters
            </p>
          </div>
        </div>

        {isLoading ? (
          <p className="p-8 text-center text-sm text-slate-400">Loading users...</p>
        ) : users.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">
            No user accounts match your current filters.
          </p>
        ) : (
          <div className="divide-y divide-white/10">
            {users.map((u) => {
              const isSelf = currentUser?.id === u.id;
              return (
                <div
                  key={u.id}
                  className="flex flex-col gap-4 px-5 py-4 transition hover:bg-white/[0.025] lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <span
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-sm font-bold",
                        u.role === "admin"
                          ? "border-violet-400/50 bg-gradient-to-br from-violet-600/40 to-indigo-600/30 text-violet-100"
                          : "border-white/15 bg-white/[0.06] text-slate-200"
                      )}
                    >
                      {(u.full_name || u.email).slice(0, 2).toUpperCase()}
                    </span>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-white truncate">{u.full_name}</span>
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                            u.role === "admin"
                              ? "border-violet-400/40 bg-violet-500/20 text-violet-200"
                              : "border-white/10 bg-white/5 text-slate-300"
                          )}
                        >
                          {u.role}
                        </span>
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                            u.is_active
                              ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                              : "border-rose-500/35 bg-rose-500/15 text-rose-300"
                          )}
                        >
                          {u.is_active ? "Active" : "Suspended"}
                        </span>
                        {isSelf && (
                          <span className="rounded-full border border-indigo-400/35 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-medium text-indigo-200">
                            You
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 truncate">
                        {u.email} · {u.timezone} · Joined {formatDateShort(u.created_at)}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-slate-300">
                        <span>
                          Tasks: <strong className="text-white">{u.tasks_count}</strong> ({u.completed_tasks_count} done)
                        </span>
                        <span>
                          Goals: <strong className="text-white">{u.goals_count}</strong>
                        </span>
                        <span>
                          Special Dates: <strong className="text-white">{u.special_events_count}</strong>
                        </span>
                        <span>
                          Memories: <strong className="text-white">{u.memories_count}</strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Row Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isSelf || updateUserMutation.isPending}
                      onClick={() =>
                        updateUserMutation.mutate({
                          id: u.id,
                          payload: { role: u.role === "admin" ? "user" : "admin" },
                        })
                      }
                      className="border-white/15 bg-white/[0.04] text-xs hover:bg-white/10"
                    >
                      <Shield className="h-3.5 w-3.5 text-violet-300" />
                      {u.role === "admin" ? "Make User" : "Make Admin"}
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isSelf || updateUserMutation.isPending}
                      onClick={() =>
                        updateUserMutation.mutate({
                          id: u.id,
                          payload: { is_active: !u.is_active },
                        })
                      }
                      className={cn(
                        "border-white/15 bg-white/[0.04] text-xs hover:bg-white/10",
                        !u.is_active && "border-emerald-500/35 text-emerald-300"
                      )}
                    >
                      {u.is_active ? (
                        <>
                          <UserX className="h-3.5 w-3.5 text-amber-300" />
                          Suspend
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5 text-emerald-300" />
                          Activate
                        </>
                      )}
                    </Button>

                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={isSelf || deleteUserMutation.isPending}
                      onClick={() => setConfirmDelete(u)}
                      aria-label={`Delete user ${u.full_name}`}
                      className="text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Delete Confirmation Modal */}
      <Dialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Delete User Account"
        description="This action permanently removes the user and all associated schedules, tasks, and memories."
      >
        {confirmDelete && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs text-rose-100">
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-300 mt-0.5" />
              <div>
                <p className="font-semibold">
                  Confirm deletion of {confirmDelete.full_name} ({confirmDelete.email})
                </p>
                <p className="mt-1 text-rose-200/80">
                  All {confirmDelete.tasks_count} tasks, {confirmDelete.goals_count} goals, and{" "}
                  {confirmDelete.memories_count} memories belonging to this account will be deleted.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                className="border-white/15 bg-white/[0.04]"
                onClick={() => setConfirmDelete(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={deleteUserMutation.isPending}
                onClick={() => deleteUserMutation.mutate(confirmDelete.id)}
              >
                <Trash2 className="h-4 w-4" />
                Delete User
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
