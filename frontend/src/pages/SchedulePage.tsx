import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Clock, RefreshCw, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { formatMinutes, formatTimeShort } from "@/lib/utils";
import { apiFetch } from "@/services/api";
import type { DailyPlan } from "@/types";

export function SchedulePage() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: plan, isLoading } = useQuery({
    queryKey: ["today-plan"],
    queryFn: () => apiFetch<DailyPlan>("/plans/today"),
  });

  const generateMutation = useMutation({
    mutationFn: () => apiFetch<DailyPlan>("/plans/generate-daily", { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["today-plan"] }),
  });

  const rescheduleMutation = useMutation({
    mutationFn: () => apiFetch<DailyPlan>("/plans/reschedule", { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["today-plan"] }),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => apiFetch<DailyPlan>(`/plans/${id}/approve`, { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["today-plan"] }),
  });

  const tz = user?.timezone || "Asia/Colombo";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Schedule</h1>
          <p className="text-sm text-muted-foreground">
            Conflict-validated daily timeline with protected breaks, meals, and buffer time
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => rescheduleMutation.mutate()}
            disabled={rescheduleMutation.isPending}
          >
            <RefreshCw className="h-4 w-4" />
            Reschedule Overdue
          </Button>
          <Button
            variant="secondary"
            onClick={() => generateMutation.mutate()}
            disabled={generateMutation.isPending}
          >
            <Sparkles className="h-4 w-4" />
            Regenerate Plan
          </Button>
          {plan && plan.status !== "approved" && (
            <Button onClick={() => approveMutation.mutate(plan.id)}>
              <CheckCircle2 className="h-4 w-4" />
              Approve Schedule
            </Button>
          )}
        </div>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Generating optimal schedule...</p>
      ) : plan ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Timeline for {plan.plan_date}</CardTitle>
                <CardDescription>
                  Total focused task time: {formatMinutes(plan.total_planned_minutes)}
                </CardDescription>
              </div>
              <Badge variant={plan.status === "approved" ? "success" : "default"}>
                {plan.status}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {plan.generated_schedule.map((block, idx) => (
                <div
                  key={`${block.start_time}-${idx}`}
                  className="flex items-center justify-between gap-4 rounded-xl border border-border bg-background/70 p-3.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground w-36 shrink-0">
                      <Clock className="h-3.5 w-3.5 text-primary" />
                      <span>
                        {formatTimeShort(block.start_time, tz)} – {formatTimeShort(block.end_time, tz)}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium truncate">{block.title}</p>
                      {block.reason && (
                        <p className="text-xs text-muted-foreground truncate">{block.reason}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {block.priority && (
                      <Badge
                        variant={
                          block.priority.toLowerCase() as "critical" | "high" | "medium" | "low"
                        }
                      >
                        {block.priority}
                      </Badge>
                    )}
                    <Badge variant="outline">{block.duration_minutes}m</Badge>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">AI Scheduling Insights</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-muted-foreground">
                {plan.ai_recommendations.map((rec, i) => (
                  <p key={i} className="rounded-lg bg-muted/60 p-2.5 text-foreground text-xs">
                    {rec}
                  </p>
                ))}
              </CardContent>
            </Card>

            {plan.unscheduled_tasks.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2 text-amber-400">
                    <AlertCircle className="h-4 w-4" />
                    Deferred Tasks
                  </CardTitle>
                  <CardDescription>Not fitted to avoid overload or overlap</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {plan.unscheduled_tasks.map((u) => (
                    <div key={u.id} className="rounded-lg border border-border p-2.5 text-xs">
                      <p className="font-medium text-foreground">{u.title}</p>
                      <p className="text-muted-foreground mt-0.5">{u.reason}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
