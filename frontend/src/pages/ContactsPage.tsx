import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Cake,
  Check,
  FileText,
  Gift,
  Heart,
  Mail,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  User,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/services/api";
import type { Contact } from "@/types";

const AVATAR_TONES = [
  "border-violet-400/40 bg-violet-500/20 text-violet-200",
  "border-indigo-400/40 bg-indigo-500/20 text-indigo-200",
  "border-pink-400/40 bg-pink-500/20 text-pink-200",
  "border-cyan-400/40 bg-cyan-500/20 text-cyan-200",
  "border-emerald-400/40 bg-emerald-500/20 text-emerald-200",
];

export function ContactsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [relFilter, setRelFilter] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);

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

  const resetForm = () => {
    setEditing(null);
    setName("");
    setRelationship("");
    setBirthday("");
    setEmail("");
    setInterests("");
    setNotes("");
  };

  const openCreate = () => {
    resetForm();
    setOpen(true);
  };

  const openEdit = (c: Contact) => {
    setEditing(c);
    setName(c.name);
    setRelationship(c.relationship || "");
    setBirthday(c.birthday || "");
    setEmail(c.email || "");
    setInterests(c.interests || "");
    setNotes(c.notes || "");
    setOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name,
        relationship: relationship || null,
        birthday: birthday || null,
        email: email || null,
        interests: interests || null,
        notes: notes || null,
      };
      if (editing) {
        return apiFetch<Contact>(`/contacts/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      }
      return apiFetch<Contact>("/contacts", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      setOpen(false);
      resetForm();
      void qc.invalidateQueries({ queryKey: ["contacts"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/contacts/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["contacts"] }),
  });

  const relationships = useMemo(() => {
    const set = new Set<string>();
    for (const c of contacts) {
      if (c.relationship?.trim()) set.add(c.relationship.trim());
    }
    return Array.from(set).sort();
  }, [contacts]);

  const filteredContacts = useMemo(() => {
    if (!relFilter) return contacts;
    return contacts.filter((c) => (c.relationship || "").trim() === relFilter);
  }, [contacts, relFilter]);

  const kpis = useMemo(() => {
    return {
      total: contacts.length,
      birthdays: contacts.filter((c) => Boolean(c.birthday)).length,
      emails: contacts.filter((c) => Boolean(c.email)).length,
      giftIdeas: contacts.filter((c) => Boolean(c.interests)).length,
    };
  }, [contacts]);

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
            <Users className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Contacts</h1>
            <p className="text-sm text-muted-foreground">
              Personal directory linked to birthdays, relationships, and gift preferences
            </p>
          </div>
        </div>
        <Button
          onClick={openCreate}
          className="h-10 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 text-white shadow-[0_8px_24px_-4px_rgba(124,58,237,0.6)] hover:from-violet-500 hover:to-indigo-400"
        >
          <Plus className="h-4 w-4" />
          Add Contact
        </Button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Total Contacts",
            value: kpis.total,
            icon: Users,
            ring: "border-indigo-500/35 bg-indigo-500/15 text-indigo-300",
          },
          {
            label: "Birthdays Saved",
            value: kpis.birthdays,
            icon: Cake,
            ring: "border-pink-500/35 bg-pink-500/15 text-pink-300",
          },
          {
            label: "Reachable Emails",
            value: kpis.emails,
            icon: Mail,
            ring: "border-cyan-500/35 bg-cyan-500/15 text-cyan-300",
          },
          {
            label: "Gift Ideas Noted",
            value: kpis.giftIdeas,
            icon: Gift,
            ring: "border-violet-500/35 bg-violet-500/15 text-violet-300",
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

      {/* Search + Relationship Filter Row */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-[#0f1123]/90 p-4 shadow-lg">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            className="pl-9 h-10"
            placeholder="Search contacts..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRelFilter("")}
            className={cn(
              "cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-medium transition",
              relFilter === ""
                ? "border-violet-400/50 bg-gradient-to-r from-violet-600 to-indigo-500 text-white"
                : "border-white/10 bg-white/[0.04] text-slate-300 hover:text-white"
            )}
          >
            All ({contacts.length})
          </button>
          {relationships.map((rel) => (
            <button
              key={rel}
              type="button"
              onClick={() => setRelFilter(rel)}
              className={cn(
                "cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-medium transition",
                relFilter === rel
                  ? "border-violet-400/50 bg-gradient-to-r from-violet-600 to-indigo-500 text-white"
                  : "border-white/10 bg-white/[0.04] text-slate-300 hover:text-white"
              )}
            >
              {rel}
            </button>
          ))}
        </div>
      </div>

      {/* Contact Cards Grid */}
      {filteredContacts.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#0f1123]/90 p-10 text-center space-y-3">
          <Users className="mx-auto h-9 w-9 text-violet-300/70" />
          <p className="text-sm font-medium text-white">No contacts found</p>
          <p className="text-xs text-slate-400">
            Add people close to you so Chronos AI can suggest personalized gift ideas and milestone reminders.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredContacts.map((c, idx) => {
            const tone = AVATAR_TONES[idx % AVATAR_TONES.length];
            const initials = c.name
              .split(/\s+/)
              .map((p) => p[0])
              .join("")
              .slice(0, 2)
              .toUpperCase();
            return (
              <div
                key={c.id}
                className="group relative flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0f1123]/90 p-5 shadow-lg transition hover:border-violet-400/40"
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={cn(
                          "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border text-sm font-bold",
                          tone
                        )}
                      >
                        {initials || <User className="h-4 w-4" />}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-white truncate">{c.name}</h3>
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-300">
                          <Heart className="h-3 w-3 text-pink-300" />
                          {c.relationship || "Contact"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        aria-label={`Edit ${c.name}`}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-300 transition hover:border-violet-400/40 hover:text-white"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteMutation.mutate(c.id)}
                        aria-label={`Delete ${c.name}`}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    {c.birthday && (
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-pink-500/30 bg-pink-500/10 px-2.5 py-1 text-pink-200">
                        <Cake className="h-3.5 w-3.5" />
                        Birthday: {c.birthday}
                      </div>
                    )}
                    {c.email && (
                      <div className="flex items-center gap-2 text-slate-300 truncate">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                        <span className="truncate">{c.email}</span>
                      </div>
                    )}
                    {c.interests && (
                      <div className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 text-slate-200">
                        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-300" />
                        <span>
                          <strong className="text-violet-200">Interests:</strong> {c.interests}
                        </span>
                      </div>
                    )}
                    {c.notes && <p className="text-slate-400 leading-relaxed">{c.notes}</p>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Contact Modal */}
      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
          resetForm();
        }}
        title={editing ? "Edit Contact" : "Add Contact"}
        description="Save relationships, birthdays, and gift preferences for smart reminders."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-200">
              Full Name <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-violet-300" />
              <Input
                className="pl-9 h-10"
                placeholder="Full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-200">Relationship</label>
              <Input
                className="h-10"
                placeholder="Relationship (e.g. Mother)"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-200">Birthday</label>
              <Input
                className="h-10"
                placeholder="Birthday (YYYY-MM-DD or MM-DD)"
                value={birthday}
                onChange={(e) => setBirthday(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-200">Email</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300" />
              <Input
                className="pl-9 h-10"
                type="email"
                placeholder="Email (optional)"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-200">
              Interests / Gift Ideas
            </label>
            <div className="relative">
              <Gift className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300" />
              <Input
                className="pl-9 h-10"
                placeholder="Interests / gift ideas"
                value={interests}
                onChange={(e) => setInterests(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-200">Notes</label>
            <div className="relative">
              <FileText className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-300" />
              <Textarea
                className="pl-9"
                placeholder="Personal notes..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
            <Button
              type="button"
              variant="outline"
              className="border-white/15 bg-white/[0.04]"
              onClick={() => {
                setOpen(false);
                resetForm();
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saveMutation.isPending}
              className="bg-gradient-to-r from-violet-600 to-indigo-500 text-white shadow-[0_8px_24px_-4px_rgba(124,58,237,0.6)]"
            >
              <Check className="h-3.5 w-3.5" />
              Save Contact
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
