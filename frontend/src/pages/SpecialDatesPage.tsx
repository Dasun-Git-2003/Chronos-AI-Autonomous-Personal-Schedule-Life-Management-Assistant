import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Cake, Heart, Plus, Sparkles, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { apiFetch } from "@/services/api";
import type { SpecialEvent } from "@/types";

export function SpecialDatesPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [eventType, setEventType] = useState("birthday");
  const [personName, setPersonName] = useState("");
  const [relationship, setRelationship] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [originalYear, setOriginalYear] = useState("");
  const [leapPolicy, setLeapPolicy] = useState<"feb28" | "mar1">("feb28");
  const [notes, setNotes] = useState("");

  const { data: events = [] } = useQuery({
    queryKey: ["special-events", filter],
    queryFn: () =>
      apiFetch<SpecialEvent[]>(`/special-events${filter ? `?event_type=${filter}` : ""}`),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<SpecialEvent>("/special-events", {
        method: "POST",
        body: JSON.stringify({
          title,
          event_type: eventType,
          person_name: personName || null,
          relationship: relationship || null,
          event_date: eventDate,
          original_year: originalYear ? Number(originalYear) : null,
          recurrence_rule: "yearly",
          reminder_days: [30, 14, 7, 3, 1, 0],
          leap_day_policy: leapPolicy,
          notes: notes || null,
        }),
      }),
    onSuccess: () => {
      setModalOpen(false);
      setTitle("");
      setPersonName("");
      setRelationship("");
      setEventDate("");
      setOriginalYear("");
      setNotes("");
      void qc.invalidateQueries({ queryKey: ["special-events"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/special-events/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["special-events"] }),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Special Dates</h1>
          <p className="text-sm text-muted-foreground">
            Birthdays, anniversaries, milestones, and automatic countdown reminders
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select className="w-44" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All Types</option>
            <option value="birthday">Birthdays</option>
            <option value="wedding_anniversary">Wedding Anniversaries</option>
            <option value="relationship_anniversary">Relationship Anniversaries</option>
            <option value="milestone">Personal Milestones</option>
          </Select>
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Special Date
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {events.length === 0 ? (
          <Card className="md:col-span-2 lg:col-span-3">
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              No special dates recorded yet. Add a birthday or anniversary to enable automated countdowns.
            </CardContent>
          </Card>
        ) : (
          events.map((ev) => (
            <Card key={ev.id} className="flex flex-col justify-between">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 text-accent">
                      {ev.event_type === "birthday" ? (
                        <Cake className="h-4 w-4" />
                      ) : ev.event_type.includes("anniversary") ? (
                        <Heart className="h-4 w-4" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                    </div>
                    <div>
                      <CardTitle className="text-base">{ev.title}</CardTitle>
                      <CardDescription>
                        {ev.person_name ? `${ev.person_name}` : ev.event_type}
                        {ev.relationship ? ` (${ev.relationship})` : ""}
                      </CardDescription>
                    </div>
                  </div>
                  <Badge variant={ev.days_remaining === 0 ? "critical" : "default"}>
                    {ev.days_remaining === 0 ? "Today" : `${ev.days_remaining}d left`}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="rounded-lg bg-muted/60 p-2.5 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Next Occurrence</span>
                    <span className="font-medium">{ev.next_occurrence}</span>
                  </div>
                  {ev.turning_age !== null && ev.turning_age !== undefined && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Turning Age</span>
                      <span className="font-medium">{ev.turning_age}</span>
                    </div>
                  )}
                  {ev.anniversary_year !== null && ev.anniversary_year !== undefined && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Anniversary Year</span>
                      <span className="font-medium">{ev.anniversary_year}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Reminders</span>
                    <span>{ev.reminder_days.map((d) => (d === 0 ? "Day of" : `${d}d`)).join(", ")}</span>
                  </div>
                </div>
                {ev.notes && <p className="text-muted-foreground">{ev.notes}</p>}
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => deleteMutation.mutate(ev.id)}
                    aria-label={`Delete ${ev.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-red-400" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Special Date"
        description="Use YYYY-MM-DD or MM-DD if the birth/original year is unknown."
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
            <Input
              placeholder="Mother's Birthday"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Type</label>
              <Select value={eventType} onChange={(e) => setEventType(e.target.value)}>
                <option value="birthday">Birthday</option>
                <option value="wedding_anniversary">Wedding Anniversary</option>
                <option value="relationship_anniversary">Relationship Anniversary</option>
                <option value="milestone">Personal Milestone</option>
                <option value="medical">Medical Appointment</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Date (YYYY-MM-DD or MM-DD)
              </label>
              <Input
                placeholder="03-12 or 1972-03-12"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Person</label>
              <Input value={personName} onChange={(e) => setPersonName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Relationship
              </label>
              <Input value={relationship} onChange={(e) => setRelationship(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Original Year (optional)
              </label>
              <Input
                type="number"
                min={1900}
                max={2100}
                value={originalYear}
                onChange={(e) => setOriginalYear(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Feb 29 Policy
              </label>
              <Select
                value={leapPolicy}
                onChange={(e) => setLeapPolicy(e.target.value as "feb28" | "mar1")}
              >
                <option value="feb28">Celebrate Feb 28</option>
                <option value="mar1">Celebrate Mar 1</option>
              </Select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Notes / Gift Ideas</label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              Save Special Date
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
