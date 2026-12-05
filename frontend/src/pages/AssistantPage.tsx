import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Check, Plus, Send, ShieldAlert, Wrench, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/services/api";
import type { Conversation, ConversationMessage } from "@/types";

const SUGGESTED_PROMPTS = [
  "What should I do today?",
  "Add a task to complete my assignment by Friday.",
  "Remember that my mother's birthday is March 12.",
  "What birthdays are coming up this month?",
  "Find two free hours tomorrow.",
  "Send my daily briefing now.",
];

export function AssistantPage() {
  const qc = useQueryClient();
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [streamingText, setStreamingText] = useState("");

  const { data: conversations = [] } = useQuery({
    queryKey: ["conversations"],
    queryFn: () => apiFetch<Conversation[]>("/assistant/conversations"),
  });

  const activeConv = conversations.find((c) => c.id === activeConvId) || conversations[0] || null;

  const sendMutation = useMutation({
    mutationFn: async (message: string) => {
      setStreamingText("");
      return apiFetch<{ conversation_id: string; message: ConversationMessage }>("/assistant/chat", {
        method: "POST",
        body: JSON.stringify({ message, conversation_id: activeConv?.id || null }),
      });
    },
    onSuccess: (res) => {
      setActiveConvId(res.conversation_id);
      setInput("");
      void qc.invalidateQueries({ queryKey: ["conversations"] });
      void qc.invalidateQueries({ queryKey: ["tasks"] });
      void qc.invalidateQueries({ queryKey: ["special-events"] });
      void qc.invalidateQueries({ queryKey: ["today-plan"] });
    },
  });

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
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["conversations"] });
      void qc.invalidateQueries({ queryKey: ["calendar-events"] });
      void qc.invalidateQueries({ queryKey: ["today-plan"] });
    },
  });

  return (
    <div className="grid gap-6 lg:grid-cols-4 h-[calc(100vh-8rem)]">
      {/* Conversations Sidebar */}
      <Card className="hidden lg:flex flex-col overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between border-b border-border p-4">
          <CardTitle className="text-sm">Conversations</CardTitle>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setActiveConvId(null)}
            title="New Conversation"
          >
            <Plus className="h-3.5 w-3.5" />
            New
          </Button>
        </CardHeader>
        <CardContent className="flex-1 overflow-y-auto p-2 space-y-1">
          {conversations.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveConvId(c.id)}
              className={`w-full text-left rounded-lg px-3 py-2 text-xs truncate cursor-pointer ${
                activeConv?.id === c.id
                  ? "bg-primary/15 text-primary font-medium"
                  : "text-muted-foreground hover:bg-muted"
              }`}
            >
              {c.title}
            </button>
          ))}
        </CardContent>
      </Card>

      {/* Main Chat Pane */}
      <Card className="lg:col-span-3 flex flex-col overflow-hidden">
        <CardHeader className="border-b border-border p-4 flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-base">Chronos AI Assistant</CardTitle>
              <p className="text-xs text-muted-foreground">
                LangGraph supervisor · Tool-calling &amp; human approval enabled
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="lg:hidden"
            onClick={() => setActiveConvId(null)}
          >
            <Plus className="h-3.5 w-3.5" />
            New
          </Button>
        </CardHeader>

        <CardContent className="flex-1 overflow-y-auto p-4 space-y-4">
          {(!activeConv || activeConv.messages.length === 0) && (
            <div className="py-8 space-y-4 text-center">
              <p className="text-sm text-muted-foreground">
                Ask Chronos to manage tasks, remember special dates, find free slots, or build your schedule.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMutation.mutate(prompt)}
                    className="rounded-full border border-border bg-muted/50 px-3 py-1.5 text-xs text-foreground hover:border-primary/50 hover:bg-primary/10 transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeConv?.messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm space-y-2 ${
                  msg.role === "user"
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-muted/40 text-foreground"
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.content}</p>

                {msg.tool_calls && msg.tool_calls.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {msg.tool_calls.map((tc, i) => (
                      <Badge key={i} variant="outline" className="text-[11px] gap-1">
                        <Wrench className="h-3 w-3 text-primary" />
                        {tc.name}
                      </Badge>
                    ))}
                  </div>
                )}

                {msg.pending_approval && (
                  <div className="mt-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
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
              </div>
            </div>
          ))}

          {streamingText && (
            <div className="max-w-[85%] rounded-2xl border border-border bg-muted/40 px-4 py-3 text-sm">
              {streamingText}
            </div>
          )}
        </CardContent>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (input.trim() && !sendMutation.isPending) {
              sendMutation.mutate(input.trim());
            }
          }}
          className="border-t border-border p-3 flex gap-2"
        >
          <Input
            placeholder="Command Chronos AI (e.g. 'Remind me to attend a meeting tomorrow at 10 AM')..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <Button type="submit" disabled={!input.trim() || sendMutation.isPending}>
            <Send className="h-4 w-4" />
            {sendMutation.isPending ? "Thinking..." : "Send"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
