import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  BookOpen,
  Cake,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Coffee,
  History,
  Laptop,
  ListChecks,
  MessageSquare,
  Mic,
  Paperclip,
  Pencil,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Users,
  Utensils,
  Wrench,
  X,
} from "lucide-react";
import chronosBotBanner from "@/assets/chronos-bot-banner.jpg";
import { ChatMarkdown } from "@/components/ChatMarkdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { cn, formatMinutes, formatTimeShort } from "@/lib/utils";
import { apiFetch } from "@/services/api";
import type { Conversation, ConversationMessage } from "@/types";

const SUGGESTED_PROMPTS = [
  "What should I focus on today?",
  "Add a task for this week.",
  "Remind me about upcoming birthdays.",
  "Find two free hours tomorrow.",
  "Reschedule my incomplete tasks.",
];

const BAR_COLORS = [
  "bg-sky-400",
  "bg-indigo-400",
  "bg-violet-400",
  "bg-amber-400",
  "bg-emerald-400",
  "bg-cyan-400",
  "bg-pink-400",
];

function pickActivityIcon(title: string) {
  const lower = title.toLowerCase();
  if (/morning|routine|coffee|breakfast/.test(lower)) return Coffee;
  if (/ml|machine learning|study|laptop|computer|course/.test(lower)) return Laptop;
  if (/project|code|dev|ai|cs50|github/.test(lower)) return Code2;
  if (/lunch|dinner|meal|break|eat/.test(lower)) return Utensils;
  if (/meeting|team|sync|call/.test(lower)) return Users;
  if (/vision|read|book|lecture/.test(lower)) return BookOpen;
  if (/english|speak|practice|voice/.test(lower)) return Mic;
  return Clock;
}

function ChronosBotBanner() {
  return (
    <div className="shrink-0 overflow-hidden rounded-2xl border border-border bg-[#0f1020] shadow-lg">
      <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-[#080914]">
        <img
          src={chronosBotBanner}
          alt="Chronos AI Assistant Companion"
          className="h-full w-full object-cover object-[center_45%]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#0f1020] to-transparent"
        />
      </div>

      <div className="px-4 pb-3.5 pt-1">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-bold text-white">Chronos AI</h2>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Online
          </span>
        </div>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
          Your personal schedule and life management assistant
        </p>
      </div>
    </div>
  );
}

function SchedulePreviewCard({
  blocks,
  title,
  subtitle,
  tz,
}: {
  blocks: Array<{ title: string; start_time: string; duration_minutes?: number }>;
  title: string;
  subtitle?: string;
  tz: string;
}) {
  return (
    <div className="mt-3 rounded-2xl border border-white/10 bg-[#0d0e1a] p-4 space-y-3 shadow-inner">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 border border-violet-500/30">
            <Calendar className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">{title}</p>
            {subtitle && <p className="text-[11px] text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-400 border border-emerald-500/30">
          <Check className="h-3 w-3" />
          {blocks.length} {blocks.length === 1 ? "activity" : "activities"}
        </span>
      </div>

      {/* Connected Timeline Rows */}
      <div className="relative space-y-1.5 before:pointer-events-none before:absolute before:bottom-3 before:left-[9px] before:top-3 before:w-[1.5px] before:bg-violet-500/35">
        {blocks.slice(0, 8).map((b, i) => {
          const ActivityIcon = pickActivityIcon(b.title);
          return (
            <div
              key={`${b.title}-${i}`}
              className="relative flex items-center gap-3 rounded-xl bg-[#151628]/90 border border-white/[0.06] px-2.5 py-2 text-xs transition hover:border-violet-500/35"
            >
              <span className="relative z-10 h-2.5 w-2.5 rounded-full bg-violet-400 ring-4 ring-[#0d0e1a] shrink-0" />
              <span className="w-16 shrink-0 font-mono text-[11px] text-slate-300">
                {formatTimeShort(b.start_time, tz)}
              </span>
              <span className={cn("h-5 w-1 rounded-full shrink-0", BAR_COLORS[i % BAR_COLORS.length])} />
              <ActivityIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="font-medium text-white truncate">{b.title}</span>
              {b.duration_minutes && (
                <span className="text-[11px] text-muted-foreground shrink-0">
                  ({formatMinutes(b.duration_minutes)})
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-2 pt-1 text-xs text-slate-300">
        <span className="flex h-4 w-4 items-center justify-center rounded bg-emerald-500 text-white shrink-0">
          <Check className="h-3 w-3" />
        </span>
        <span>I&apos;ve added these activities to your calendar and task list.</span>
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <Link to="/calendar">
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs border-violet-500/55 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25"
          >
            <Calendar className="h-3.5 w-3.5" />
            View in Calendar
          </Button>
        </Link>
        <Link to="/tasks">
          <Button size="sm" variant="outline" className="h-8 text-xs border-white/15 bg-white/[0.03]">
            <ListChecks className="h-3.5 w-3.5" />
            View Tasks
          </Button>
        </Link>
        <Link to="/schedule">
          <Button size="sm" variant="outline" className="h-8 text-xs border-white/15 bg-white/[0.03]">
            <Pencil className="h-3.5 w-3.5" />
            Modify Schedule
          </Button>
        </Link>
      </div>
    </div>
  );
}

export function AssistantPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  const tz = user?.timezone || "Asia/Colombo";

  const { data: conversations = [] } = useQuery({
    queryKey: ["conversations"],
    queryFn: () => apiFetch<Conversation[]>("/assistant/conversations"),
  });

  const activeConv = useMemo(
    () =>
      activeConvId === "__new__"
        ? null
        : conversations.find((c) => c.id === activeConvId) || conversations[0] || null,
    [conversations, activeConvId]
  );

  const invalidateAll = () => {
    for (const key of [
      "conversations",
      "tasks",
      "calendar-events",
      "special-events",
      "special-events-upcoming",
      "today-plan",
      "contacts",
      "reminders",
      "notifications",
      "memories",
      "analytics-productivity",
    ]) {
      void qc.invalidateQueries({ queryKey: [key] });
    }
  };

  const sendMutation = useMutation({
    mutationFn: (message: string) =>
      apiFetch<{ conversation_id: string; message: ConversationMessage }>("/assistant/chat", {
        method: "POST",
        body: JSON.stringify({ message, conversation_id: activeConv?.id || null }),
      }),
    onSuccess: (res) => {
      setActiveConvId(res.conversation_id);
      setInput("");
      invalidateAll();
    },
  });

  useEffect(() => {
    if (typeof messagesEndRef.current?.scrollIntoView === "function") {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [activeConv?.messages.length, sendMutation.isPending]);

  const approvalMutation = useMutation({
    mutationFn: ({
      decision,
      conversationId,
      messageId,
    }: {
      decision: "approve" | "reject";
      conversationId: string;
      messageId: string;
    }) =>
      apiFetch(`/assistant/${decision}-action`, {
        method: "POST",
        body: JSON.stringify({ conversation_id: conversationId, message_id: messageId }),
      }),
    onSuccess: () => invalidateAll(),
  });

  const prefillPrompt = (template: string, autoSend = false) => {
    if (autoSend) {
      sendMutation.mutate(template);
    } else {
      setInput(template);
      inputRef.current?.focus();
    }
  };

  const renderMessageCards = (msg: ConversationMessage) => {
    const cards = msg.structured_cards || [];
    if (!cards.length) return null;

    const scheduleCard = cards.find((c) => c.type === "schedule");
    const calCards = cards.filter((c) => c.type === "calendar_event");

    if (scheduleCard) {
      const plan = scheduleCard.data as {
        plan_date?: string;
        generated_schedule?: Array<{ title: string; start_time: string; duration_minutes: number }>;
      };
      const blocks = plan.generated_schedule || [];
      if (blocks.length) {
        return (
          <SchedulePreviewCard
            title={`Schedule for ${plan.plan_date || "Today"}`}
            subtitle="Validated timeline with protected breaks"
            blocks={blocks}
            tz={tz}
          />
        );
      }
    }

    if (calCards.length > 0) {
      const blocks = calCards.map((c) => {
        const d = c.data as { title: string; start_time: string };
        return { title: d.title, start_time: d.start_time, duration_minutes: 60 };
      });
      return (
        <SchedulePreviewCard
          title="Added Calendar Schedule"
          subtitle={`${blocks.length} scheduled item(s)`}
          blocks={blocks}
          tz={tz}
        />
      );
    }

    return null;
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_296px] xl:grid-cols-[1fr_320px] min-h-[calc(100vh-5.5rem)] lg:h-[calc(100vh-5.5rem)]">
      {/* MAIN CHAT PANEL */}
      <div className="relative flex min-h-0 flex-col rounded-2xl border border-border bg-card/90 overflow-hidden">
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <div>
            <h1 className="text-lg font-bold tracking-tight">AI Assistant</h1>
            <p className="text-xs text-muted-foreground">Your personal AI productivity partner</p>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => setActiveConvId("__new__")}>
              <Plus className="h-4 w-4" />
              New Chat
            </Button>
            <Button
              size="icon"
              variant="outline"
              onClick={() => setHistoryOpen((v) => !v)}
              aria-label="Toggle chat history"
              title="Conversation History"
            >
              <History className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Slide-down History Drawer */}
        {historyOpen && (
          <div className="border-b border-border bg-background/85 px-5 py-3 space-y-2 max-h-48 overflow-y-auto">
            <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
              <span>Recent Conversations</span>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="hover:text-foreground cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setActiveConvId(c.id);
                    setHistoryOpen(false);
                  }}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-xs truncate max-w-[220px] cursor-pointer",
                    activeConv?.id === c.id
                      ? "border-violet-500/60 bg-violet-500/15 text-violet-200"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  )}
                >
                  {c.title}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Messages Scroll Area */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {(!activeConv || activeConv.messages.length === 0) && (
            <div className="flex h-full flex-col items-center justify-center text-center space-y-3 py-10">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border border-violet-500/40 bg-violet-500/15 text-violet-300 shadow-[0_0_24px_rgba(139,92,246,0.3)]">
                <Sparkles className="h-5 w-5" />
              </div>
              <p className="text-sm font-medium text-foreground">
                Ask Chronos to plan your day, update tasks, or remember important dates
              </p>
              <p className="text-xs text-muted-foreground max-w-md">
                Try a quick action or suggested prompt on the right, or paste a full timetable and task list below.
              </p>
            </div>
          )}

          {activeConv?.messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={msg.id}
                className={cn("flex items-start gap-3", isUser ? "justify-end" : "justify-start")}
              >
                {!isUser && (
                  <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-violet-400/70 bg-violet-950/60 shadow-[0_0_16px_rgba(56,189,248,0.35)]">
                    <span className="h-3.5 w-3.5 rounded-full border-2 border-sky-300" />
                  </div>
                )}

                <div
                  className={cn(
                    "max-w-[85%] rounded-2xl px-4 py-3 break-words [overflow-wrap:anywhere]",
                    isUser
                      ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-violet-600/20"
                      : "border border-border bg-[#151626] text-foreground"
                  )}
                >
                  {isUser ? (
                    <ChatMarkdown content={msg.content} inverse />
                  ) : (
                    <ChatMarkdown content={msg.content} />
                  )}

                  {!isUser && renderMessageCards(msg)}

                  {!isUser && msg.tool_calls && msg.tool_calls.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {msg.tool_calls.slice(0, 6).map((tc, i) => (
                        <Badge key={i} variant="outline" className="text-[11px] gap-1 bg-background/50">
                          <Wrench className="h-3 w-3 text-sky-400" />
                          {tc.name}
                        </Badge>
                      ))}
                      {msg.tool_calls.length > 6 && (
                        <Badge variant="outline" className="text-[11px]">
                          +{msg.tool_calls.length - 6} more tools
                        </Badge>
                      )}
                    </div>
                  )}

                  {msg.pending_approval && (
                    <div className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-medium text-amber-300">
                        <ShieldAlert className="h-4 w-4" />
                        Approval Required: {msg.pending_approval.summary}
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() =>
                            approvalMutation.mutate({
                              decision: "approve",
                              conversationId: activeConv.id,
                              messageId: msg.id,
                            })
                          }
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            approvalMutation.mutate({
                              decision: "reject",
                              conversationId: activeConv.id,
                              messageId: msg.id,
                            })
                          }
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                      </div>
                    </div>
                  )}

                  <p
                    className={cn(
                      "mt-1.5 text-[10px]",
                      isUser ? "text-right text-white/75" : "text-muted-foreground"
                    )}
                  >
                    {formatTimeShort(msg.created_at, tz)}
                  </p>
                </div>

                  {isUser && (
                  <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-xs font-semibold text-white ring-2 ring-violet-400/40">
                    {user?.full_name?.[0]?.toUpperCase() || "U"}
                  </div>
                )}
              </div>
            );
          })}

          {sendMutation.isPending && (
            <div className="flex items-start gap-3">
              <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-violet-400/70 bg-violet-950/60 shadow-[0_0_16px_rgba(56,189,248,0.45)] animate-pulse">
                <span className="h-3.5 w-3.5 rounded-full border-2 border-sky-300" />
              </div>
              <div className="rounded-2xl border border-border bg-[#151626] px-4 py-3 text-xs text-slate-300">
                Chronos AI is planning and updating your workspace...
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Bottom Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (input.trim() && !sendMutation.isPending) {
              sendMutation.mutate(input.trim());
            }
          }}
          className="border-t border-border bg-background/50 p-3.5"
        >
          <div className="flex items-end gap-2 rounded-2xl border border-border bg-card px-3 py-2 focus-within:border-violet-500/60 focus-within:ring-2 focus-within:ring-violet-500/20">
            <Paperclip className="mb-2 h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
            <textarea
              ref={inputRef}
              rows={1}
              placeholder="Type a message... (Shift+Enter for new line)"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (input.trim() && !sendMutation.isPending) {
                    sendMutation.mutate(input.trim());
                  }
                }
              }}
              className="max-h-40 min-h-[36px] flex-1 resize-none overflow-y-auto bg-transparent py-1.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            <Button
              type="submit"
              size="icon"
              disabled={!input.trim() || sendMutation.isPending}
              aria-label="Send message"
              className="h-9 w-9 rounded-xl shrink-0"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </form>
      </div>

      {/* RIGHT COMPANION SIDEBAR */}
      <aside className="hidden lg:flex min-h-0 flex-col gap-3 overflow-y-auto pr-0.5">
        <ChronosBotBanner />

        {/* Quick Actions 2x2 */}
        <div className="shrink-0 rounded-2xl border border-border bg-card/90 p-3.5 space-y-2.5">
          <h3 className="text-sm font-semibold text-foreground">Quick Actions</h3>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => prefillPrompt("Add a task to ")}
              className="flex items-center gap-2 rounded-xl border border-border bg-background/60 px-2.5 py-2 text-xs font-medium text-foreground hover:border-violet-500/50 hover:bg-violet-500/10 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4 text-violet-400 shrink-0" />
              <span>Add Task</span>
            </button>
            <button
              type="button"
              onClick={() => prefillPrompt("Remind me to attend a meeting tomorrow at 10 AM")}
              className="flex items-center gap-2 rounded-xl border border-border bg-background/60 px-2.5 py-2 text-xs font-medium text-foreground hover:border-sky-500/50 hover:bg-sky-500/10 transition-colors cursor-pointer"
            >
              <Calendar className="h-4 w-4 text-sky-400 shrink-0" />
              <span>Create Event</span>
            </button>
            <button
              type="button"
              onClick={() => prefillPrompt("Remember that my friend's birthday is ")}
              className="flex items-center gap-2 rounded-xl border border-border bg-background/60 px-2.5 py-2 text-xs font-medium text-foreground hover:border-fuchsia-500/50 hover:bg-fuchsia-500/10 transition-colors cursor-pointer"
            >
              <Cake className="h-4 w-4 text-fuchsia-400 shrink-0" />
              <span>Add Birthday</span>
            </button>
            <button
              type="button"
              onClick={() => prefillPrompt("What should I do today?", true)}
              className="flex items-center gap-2 rounded-xl border border-border bg-background/60 px-2.5 py-2 text-xs font-medium text-foreground hover:border-indigo-500/50 hover:bg-indigo-500/10 transition-colors cursor-pointer"
            >
              <Clock className="h-4 w-4 text-indigo-400 shrink-0" />
              <span>Plan My Day</span>
            </button>
          </div>
        </div>

        {/* Suggested Prompts */}
        <div className="shrink-0 rounded-2xl border border-border bg-card/90 p-3.5 space-y-2">
          <h3 className="text-sm font-semibold text-foreground">Suggested Prompts</h3>
          <div className="space-y-1.5">
            {SUGGESTED_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => sendMutation.mutate(prompt)}
                className="flex w-full items-center gap-2.5 rounded-xl border border-border bg-background/60 px-3 py-2 text-left text-xs text-muted-foreground hover:border-violet-500/50 hover:bg-violet-500/10 hover:text-foreground transition-colors cursor-pointer"
              >
                <MessageSquare className="h-3.5 w-3.5 text-violet-400 shrink-0" />
                <span className="truncate">{prompt}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
