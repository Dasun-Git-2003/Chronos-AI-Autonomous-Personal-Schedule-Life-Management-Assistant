import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Trash2, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { apiFetch } from "@/services/api";
import type { Contact } from "@/types";

export function ContactsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);

  const [name, setName] = useState("");
  const [relationship, setRelationship] = useState("");
  const [birthday, setBirthday] = useState("");
  const [email, setEmail] = useState("");
  const [interests, setInterests] = useState("");
  const [notes, setNotes] = useState("");

  const { data: contacts = [] } = useQuery({
    queryKey: ["contacts", search],
    queryFn: () =>
      apiFetch<Contact[]>(`/contacts${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<Contact>("/contacts", {
        method: "POST",
        body: JSON.stringify({
          name,
          relationship: relationship || null,
          birthday: birthday || null,
          email: email || null,
          interests: interests || null,
          notes: notes || null,
        }),
      }),
    onSuccess: () => {
      setOpen(false);
      setName("");
      setRelationship("");
      setBirthday("");
      setEmail("");
      setInterests("");
      setNotes("");
      void qc.invalidateQueries({ queryKey: ["contacts"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/contacts/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["contacts"] }),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Contacts</h1>
          <p className="text-sm text-muted-foreground">
            Optional user-controlled directory linked to special dates and gift preferences
          </p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" />
          Add Contact
        </Button>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="Search contacts..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {contacts.map((c) => (
          <Card key={c.id}>
            <CardHeader className="flex flex-row items-start justify-between pb-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base">{c.name}</CardTitle>
                  <CardDescription>{c.relationship || "Contact"}</CardDescription>
                </div>
              </div>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => deleteMutation.mutate(c.id)}
                aria-label={`Delete ${c.name}`}
              >
                <Trash2 className="h-4 w-4 text-muted-foreground" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {c.birthday && <Badge variant="secondary">Birthday: {c.birthday}</Badge>}
              {c.email && <p className="text-muted-foreground">Email: {c.email}</p>}
              {c.interests && <p className="text-foreground">Interests: {c.interests}</p>}
              {c.notes && <p className="text-muted-foreground">{c.notes}</p>}
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={open} onClose={() => setOpen(false)} title="Add Contact">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-3"
        >
          <Input placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} required />
          <div className="grid grid-cols-2 gap-3">
            <Input
              placeholder="Relationship (e.g. Mother)"
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
            />
            <Input
              placeholder="Birthday (YYYY-MM-DD or MM-DD)"
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
            />
          </div>
          <Input
            type="email"
            placeholder="Email (optional)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Input
            placeholder="Interests / gift ideas"
            value={interests}
            onChange={(e) => setInterests(e.target.value)}
          />
          <Textarea
            placeholder="Personal notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              Save Contact
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
