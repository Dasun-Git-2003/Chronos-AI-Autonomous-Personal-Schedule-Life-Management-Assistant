import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { formatDateShort, formatTimeShort } from "@/lib/utils";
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

export function RemindersPage() {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [channel, setChannel] = useState<"in_app" | "email" | "telegram">("in_app");
  const [reminderTime, setReminderTime] = useState("");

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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reminders &amp; Notifications</h1>
          <p className="text-sm text-muted-foreground">
            Proactive alerts with quiet hours and duplicate protection
          </p>
        </div>
        <Button variant="secondary" onClick={() => syncMutation.mutate()}>
          <RefreshCw className="h-4 w-4" />
          Check Due Reminders
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add Custom Reminder</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (title && reminderTime) createMutation.mutate();
            }}
            className="grid gap-3 sm:grid-cols-4"
          >
            <Input
              className="sm:col-span-2"
              placeholder="Reminder title..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <Input
              type="datetime-local"
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
              required
            />
            <div className="flex gap-2">
              <Select
                value={channel}
                onChange={(e) => setChannel(e.target.value as "in_app" | "email" | "telegram")}
              >
                <option value="in_app">In-App</option>
                <option value="email">Email</option>
                <option value="telegram">Telegram</option>
              </Select>
              <Button type="submit">
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell className="h-4 w-4 text-primary" />
              Scheduled Reminders
            </CardTitle>
            <CardDescription>{reminders.length} tracked</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {reminders.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm"
              >
                <div>
                  <p className="font-medium">{r.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateShort(r.reminder_time)} {formatTimeShort(r.reminder_time)} ·{" "}
                    {r.notification_channel}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={r.status === "sent" ? "success" : "secondary"}>{r.status}</Badge>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => deleteMutation.mutate(r.id)}
                    aria-label="Delete reminder"
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">In-App Notification Feed</CardTitle>
            <CardDescription>{notifications.filter((n) => !n.is_read).length} unread</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`flex items-center justify-between gap-3 rounded-lg border p-3 text-sm ${
                  n.is_read ? "border-border opacity-70" : "border-primary/40 bg-primary/5"
                }`}
              >
                <div>
                  <p className="font-medium">{n.title}</p>
                  <p className="text-xs text-muted-foreground">{n.message}</p>
                </div>
                {!n.is_read && (
                  <Button size="sm" variant="ghost" onClick={() => readMutation.mutate(n.id)}>
                    <Check className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
