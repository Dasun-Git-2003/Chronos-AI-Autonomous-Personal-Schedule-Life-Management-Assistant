import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import listPlugin from "@fullcalendar/list";
import timeGridPlugin from "@fullcalendar/timegrid";
import { Plus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { apiFetch } from "@/services/api";
import type { CalendarEvent, SpecialEvent, Task } from "@/types";

export function CalendarPage() {
  const qc = useQueryClient();
  const [categoryFilter, setCategoryFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState("Work");

  const { data: calEvents = [] } = useQuery({
    queryKey: ["calendar-events"],
    queryFn: () => apiFetch<CalendarEvent[]>("/calendar/events"),
  });

  const { data: specialEvents = [] } = useQuery({
    queryKey: ["special-events"],
    queryFn: () => apiFetch<SpecialEvent[]>("/special-events"),
  });

  const { data: tasks = [] } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiFetch<Task[]>("/tasks"),
  });

  const syncMutation = useMutation({
    mutationFn: () => apiFetch("/calendar/sync", { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["calendar-events"] }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch("/calendar/events", {
        method: "POST",
        body: JSON.stringify({
          title,
          description: description || null,
          start_time: new Date(startTime).toISOString(),
          end_time: new Date(endTime).toISOString(),
          location: location || null,
          category,
        }),
      }),
    onSuccess: () => {
      setCreateOpen(false);
      setTitle("");
      setDescription("");
      setStartTime("");
      setEndTime("");
      setLocation("");
      void qc.invalidateQueries({ queryKey: ["calendar-events"] });
    },
  });

  const fcEvents = useMemo(() => {
    const items: Array<Record<string, unknown>> = [];

    for (const ev of calEvents) {
      if (categoryFilter && (ev.category || "Work") !== categoryFilter) continue;
      items.push({
        id: `cal-${ev.id}`,
        title: ev.title,
        start: ev.start_time,
        end: ev.end_time,
        allDay: ev.all_day,
        backgroundColor: ev.source.includes("google") ? "#6366f1" : "#3b82f6",
        borderColor: ev.source.includes("google") ? "#6366f1" : "#3b82f6",
      });
    }

    for (const se of specialEvents) {
      if (!se.next_occurrence) continue;
      if (categoryFilter && categoryFilter !== "Special") continue;
      const prefix = se.event_type === "birthday" ? "Birthday" : "Anniversary";
      items.push({
        id: `sp-${se.id}`,
        title: `${prefix}: ${se.title}`,
        start: se.next_occurrence,
        allDay: true,
        backgroundColor: "#8b5cf6",
        borderColor: "#8b5cf6",
      });
    }

    for (const t of tasks) {
      if (!t.deadline || t.status === "Completed") continue;
      if (categoryFilter && categoryFilter !== "Deadlines") continue;
      items.push({
        id: `dl-${t.id}`,
        title: `Due: ${t.title}`,
        start: t.deadline,
        allDay: false,
        backgroundColor: "#f59e0b",
        borderColor: "#f59e0b",
      });
    }
    return items;
  }, [calEvents, specialEvents, tasks, categoryFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Calendar</h1>
          <p className="text-sm text-muted-foreground">
            Unified view of synced Google Calendar events, deadlines, and special dates
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            className="w-40"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">All Layers</option>
            <option value="Work">Work</option>
            <option value="Education">Education</option>
            <option value="Personal">Personal</option>
            <option value="Special">Birthdays &amp; Anniversaries</option>
            <option value="Deadlines">Task Deadlines</option>
          </Select>
          <Button variant="secondary" onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending}>
            <RefreshCw className="h-4 w-4" />
            {syncMutation.isPending ? "Syncing..." : "Sync Google Calendar"}
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            New Event
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-4">
          <FullCalendar
            plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
            initialView="dayGridMonth"
            headerToolbar={{
              left: "prev,next today",
              center: "title",
              right: "dayGridMonth,timeGridWeek,timeGridDay,listWeek",
            }}
            events={fcEvents}
            height="auto"
            selectable
            select={(info) => {
              setStartTime(`${info.startStr.slice(0, 10)}T09:00`);
              setEndTime(`${info.startStr.slice(0, 10)}T10:00`);
              setCreateOpen(true);
            }}
          />
        </CardContent>
      </Card>

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Calendar Event"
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Start</label>
              <Input
                type="datetime-local"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">End</label>
              <Input
                type="datetime-local"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Category</label>
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="Work">Work</option>
                <option value="Education">Education</option>
                <option value="Personal">Personal</option>
                <option value="Health">Health</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Location</label>
              <Input value={location} onChange={(e) => setLocation(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Description</label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              Create Event
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
