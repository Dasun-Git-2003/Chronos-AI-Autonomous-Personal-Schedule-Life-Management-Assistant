import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Target, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { apiFetch } from "@/services/api";
import type { Goal } from "@/types";

export function GoalsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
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
        body: JSON.stringify({ progress: Math.min(100, progress) }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["goals"] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/goals/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["goals"] }),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Personal Goals</h1>
          <p className="text-sm text-muted-foreground">Track long-term milestones and weekly progress</p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" />
          New Goal
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {goals.map((g) => (
          <Card key={g.id}>
            <CardHeader className="flex flex-row items-start justify-between pb-2">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-primary" />
                <div>
                  <CardTitle className="text-base">{g.title}</CardTitle>
                  {g.target_date && <CardDescription>Target: {g.target_date}</CardDescription>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={g.status === "completed" ? "success" : "default"}>{g.status}</Badge>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => deleteMutation.mutate(g.id)}
                  aria-label={`Delete ${g.title}`}
                >
                  <Trash2 className="h-4 w-4 text-muted-foreground" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {g.description && <p className="text-xs text-muted-foreground">{g.description}</p>}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span>Progress</span>
                  <span className="font-semibold">{g.progress}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-primary transition-all"
                    style={{ width: `${g.progress}%` }}
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={g.progress >= 100}
                  onClick={() => progressMutation.mutate({ id: g.id, progress: g.progress + 10 })}
                >
                  +10% Progress
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={open} onClose={() => setOpen(false)} title="Create Personal Goal">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-3"
        >
          <Input placeholder="Goal title" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <Textarea
            placeholder="Why this matters..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">Target Date</label>
            <Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Goal</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
