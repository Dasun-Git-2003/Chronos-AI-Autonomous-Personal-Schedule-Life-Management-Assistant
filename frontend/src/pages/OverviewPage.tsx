import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Gift,
  ListTodo,
  Mail,
  Plus,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { formatMinutes } from "@/lib/utils";
import { apiFetch } from "@/services/api";
import type { SpecialEvent, Task } from "@/types";

export function OverviewPage() {
  const { user, preferences } = useAuth();
  const qc = useQueryClient();
  const [quickTitle, setQuickTitle] = useState("");

  const { data: tasks = [] } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiFetch<Task[]>("/tasks"),
  });

  const { data: upcomingEvents = [] } = useQuery({
    queryKey: ["special-events-upcoming"],
    queryFn: () => apiFetch<SpecialEvent[]>("/special-events/upcoming?days=30"),
  });

  const quickAddMutation = useMutation({
    mutationFn: (title: string) =>
      apiFetch<Task>("/tasks", {
        method: "POST",
        body: JSON.stringify({ title, priority: "Medium", estimated_duration_minutes: 45 }),
      }),
    onSuccess: () => {
      setQuickTitle("");
      void qc.invalidateQueries({ queryKey: ["tasks"] });
    },
  });

  const completeMutation = useMutation({
    mutationFn: (taskId: string) =>
      apiFetch<Task>(`/tasks/${taskId}/complete`, { method: "POST", body: JSON.stringify({}) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["tasks"] });
    },
  });

  const completedCount = tasks.filter((t) => t.status === "Completed").length;
  const overdueCount = tasks.filter((t) => t.status === "Overdue").length;
  const pendingCount = tasks.filter((t) => !["Completed", "Cancelled"].includes(t.status)).length;
  const completionPct = tasks.length ? Math.round((completedCount / tasks.length) * 100) : 0;

  const highPriorityTasks = tasks
    .filter((t) => !["Completed", "Cancelled"].includes(t.status))
    .slice(0, 5);

  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {greeting}, {user?.full_name.split(" ")[0] || "Commander"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {new Intl.DateTimeFormat("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
              year: "numeric",
              timeZone: user?.timezone || "Asia/Colombo",
            }).format(now)}{" "}
            · {user?.timezone || "Asia/Colombo"}
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-xs text-muted-foreground">
          <Mail className="h-4 w-4 text-primary" />
          <span>
            Next Daily Briefing:{" "}
            <strong className="text-foreground">{preferences?.daily_email_time || "06:00"}</strong>
          </span>
        </div>
      </div>

      {/* Quick-add bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (quickTitle.trim()) quickAddMutation.mutate(quickTitle.trim());
        }}
        className="flex gap-2"
      >
        <Input
          placeholder="Quick-add a task (e.g., Review Neural Networks notes by 6 PM)..."
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
        />
        <Button type="submit" disabled={!quickTitle.trim() || quickAddMutation.isPending}>
          <Plus className="h-4 w-4" />
          Add Task
        </Button>
      </form>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Pending Tasks</CardDescription>
            <ListTodo className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{pendingCount}</div>
            <p className="text-xs text-muted-foreground mt-1">{tasks.length} total active items</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Completed</CardDescription>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{completedCount}</div>
            <p className="text-xs text-muted-foreground mt-1">{completionPct}% completion rate</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Overdue</CardDescription>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overdueCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Needs immediate scheduling</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Special Dates (30d)</CardDescription>
            <Gift className="h-4 w-4 text-accent" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{upcomingEvents.length}</div>
            <p className="text-xs text-muted-foreground mt-1">Birthdays &amp; anniversaries</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Split Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              Priority Queue
            </CardTitle>
            <CardDescription>Top tasks ranked by Chronos deterministic priority score</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {highPriorityTasks.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">
                All clear! Add a task above or ask Chronos AI to plan your day.
              </p>
            ) : (
              highPriorityTasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/60 p-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium truncate">{task.title}</span>
                      <Badge
                        variant={
                          task.priority.toLowerCase() as "critical" | "high" | "medium" | "low"
                        }
                      >
                        {task.priority}
                      </Badge>
                    </div>
                    <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatMinutes(task.estimated_duration_minutes)}
                      </span>
                      <span>Score: {Math.round(task.priority_score)}</span>
                      {task.status === "Overdue" && <span className="text-red-400">Overdue</span>}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => completeMutation.mutate(task.id)}
                  >
                    Complete
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Gift className="h-4 w-4 text-accent" />
              Upcoming Special Dates
            </CardTitle>
            <CardDescription>Never miss a birthday or milestone</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {upcomingEvents.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">
                No special dates in the next 30 days.
              </p>
            ) : (
              upcomingEvents.slice(0, 5).map((ev) => (
                <div key={ev.id} className="rounded-lg border border-border bg-background/60 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-sm">{ev.title}</span>
                    <Badge variant="default">
                      {ev.days_remaining === 0 ? "Today" : `${ev.days_remaining}d`}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {ev.next_occurrence}
                    {ev.turning_age !== null && ev.turning_age !== undefined
                      ? ` · Turning ${ev.turning_age}`
                      : ""}
                    {ev.anniversary_year !== null && ev.anniversary_year !== undefined
                      ? ` · Year ${ev.anniversary_year}`
                      : ""}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
