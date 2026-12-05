import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, LayoutGrid, List, Plus, Search, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { formatDateShort, formatMinutes } from "@/lib/utils";
import { apiFetch } from "@/services/api";
import type { Category, Task, TaskPriority } from "@/types";

export function TasksPage() {
  const qc = useQueryClient();
  const [view, setView] = useState<"list" | "kanban">("list");
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("Medium");
  const [categoryId, setCategoryId] = useState("");
  const [duration, setDuration] = useState(45);
  const [deadline, setDeadline] = useState("");

  const { data: tasks = [] } = useQuery({
    queryKey: ["tasks", priorityFilter, statusFilter, search],
    queryFn: () => {
      const params = new URLSearchParams();
      if (priorityFilter) params.set("priority", priorityFilter);
      if (statusFilter) params.set("status", statusFilter);
      if (search) params.set("search", search);
      const q = params.toString();
      return apiFetch<Task[]>(`/tasks${q ? `?${q}` : ""}`);
    },
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => apiFetch<Category[]>("/tasks/categories"),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<Task>("/tasks", {
        method: "POST",
        body: JSON.stringify({
          title,
          description: description || null,
          priority,
          category_id: categoryId || null,
          estimated_duration_minutes: duration,
          deadline: deadline ? new Date(deadline).toISOString() : null,
        }),
      }),
    onSuccess: () => {
      setCreateOpen(false);
      setTitle("");
      setDescription("");
      setDeadline("");
      void qc.invalidateQueries({ queryKey: ["tasks"] });
    },
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/tasks/${id}/complete`, { method: "POST", body: JSON.stringify({}) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["tasks"] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/tasks/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["tasks"] }),
  });

  const columns = ["Pending", "Scheduled", "In Progress", "Overdue", "Completed"] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tasks</h1>
          <p className="text-sm text-muted-foreground">Manage priorities, deadlines, and subtasks</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-border p-0.5 bg-card">
            <button
              type="button"
              onClick={() => setView("list")}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium flex items-center gap-1 cursor-pointer ${
                view === "list" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => setView("kanban")}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium flex items-center gap-1 cursor-pointer ${
                view === "kanban" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Board
            </button>
          </div>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            New Task
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search tasks..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
          <option value="">All Priorities</option>
          <option value="Critical">Critical</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </Select>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          {columns.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
      </div>

      {view === "list" ? (
        <div className="space-y-2.5">
          {tasks.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No tasks match your filters. Create one to get started.
              </CardContent>
            </Card>
          ) : (
            tasks.map((task) => (
              <Card key={task.id}>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-medium ${
                          task.status === "Completed" ? "line-through text-muted-foreground" : ""
                        }`}
                      >
                        {task.title}
                      </span>
                      <Badge
                        variant={
                          task.priority.toLowerCase() as "critical" | "high" | "medium" | "low"
                        }
                      >
                        {task.priority}
                      </Badge>
                      <Badge variant={task.status === "Completed" ? "success" : "secondary"}>
                        {task.status}
                      </Badge>
                      {task.category && <Badge variant="outline">{task.category.name}</Badge>}
                    </div>
                    {task.description && (
                      <p className="text-xs text-muted-foreground line-clamp-1">{task.description}</p>
                    )}
                    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                      <span>Est: {formatMinutes(task.estimated_duration_minutes)}</span>
                      <span>Score: {Math.round(task.priority_score)}</span>
                      {task.deadline && <span>Due: {formatDateShort(task.deadline)}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {task.status !== "Completed" && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => completeMutation.mutate(task.id)}
                      >
                        <Check className="h-3.5 w-3.5" />
                        Done
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Delete ${task.title}`}
                      onClick={() => deleteMutation.mutate(task.id)}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground hover:text-red-400" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-5">
          {columns.map((col) => {
            const items = tasks.filter((t) => t.status === col);
            return (
              <Card key={col} className="bg-card/50">
                <CardHeader className="p-3 pb-2">
                  <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground flex justify-between">
                    <span>{col}</span>
                    <span>{items.length}</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 pt-1 space-y-2">
                  {items.map((task) => (
                    <div key={task.id} className="rounded-lg border border-border bg-background p-2.5 space-y-1.5">
                      <p className="text-sm font-medium">{task.title}</p>
                      <div className="flex items-center justify-between text-xs">
                        <Badge
                          variant={
                            task.priority.toLowerCase() as "critical" | "high" | "medium" | "low"
                          }
                        >
                          {task.priority}
                        </Badge>
                        <span className="text-muted-foreground">
                          {formatMinutes(task.estimated_duration_minutes)}
                        </span>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Task"
        description="Chronos will automatically score priority and slot it into your schedule."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Title</label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Description</label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Priority</label>
              <Select value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Category</label>
              <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Estimated Minutes
              </label>
              <Input
                type="number"
                min={5}
                max={720}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Deadline</label>
              <Input
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Creating..." : "Create Task"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
