import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Inbox,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn, formatDateShort, formatTimeShort } from "@/lib/utils";
import { apiFetch } from "@/services/api";
import type { EmailLog } from "@/types";

export function EmailHistoryPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"all" | "sent" | "failed">("all");
  const [previewHtml, setPreviewHtml] = useState<{ subject: string; html: string } | null>(null);

  const { data: logs = [] } = useQuery({
    queryKey: ["email-history"],
    queryFn: () => apiFetch<EmailLog[]>("/emails/history"),
  });

  const sendTestMutation = useMutation({
    mutationFn: () => apiFetch<EmailLog>("/emails/send-test", { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["email-history"] }),
  });

  const retryMutation = useMutation({
    mutationFn: (id: string) => apiFetch<EmailLog>(`/emails/${id}/retry`, { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["email-history"] }),
  });

  const handlePreviewLive = async () => {
    const res = await apiFetch<{ subject: string; html_body: string }>("/emails/preview");
    setPreviewHtml({ subject: res.subject, html: res.html_body });
  };

  const stats = useMemo(() => {
    const delivered = logs.filter((l) => l.delivery_status.includes("sent")).length;
    const failed = logs.filter((l) => l.delivery_status === "failed").length;
    const briefings = logs.filter((l) => l.email_type.includes("daily") || l.email_type.includes("briefing")).length;
    return {
      total: logs.length,
      delivered,
      failed,
      briefings,
    };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    if (filter === "failed") return logs.filter((l) => l.delivery_status === "failed");
    if (filter === "sent") return logs.filter((l) => l.delivery_status.includes("sent"));
    return logs;
  }, [logs, filter]);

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
        </svg>
      </div>

      {/* Header */}
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-violet-400/35 bg-gradient-to-br from-violet-600/35 to-indigo-600/25 text-violet-200 shadow-[0_0_24px_rgba(124,58,237,0.35)]">
            <Mail className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Email History</h1>
            <p className="text-sm text-muted-foreground">
              Daily briefings, evening summaries, weekly reports, and live HTML preview
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button
            variant="outline"
            onClick={() => void handlePreviewLive()}
            className="h-10 rounded-xl border-white/15 bg-[#121428]/90 text-slate-200 hover:bg-white/10"
          >
            <Eye className="h-4 w-4 text-violet-300" />
            Preview Today&apos;s Briefing
          </Button>
          <Button
            onClick={() => sendTestMutation.mutate()}
            disabled={sendTestMutation.isPending}
            className="h-10 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 text-white shadow-[0_8px_24px_-4px_rgba(124,58,237,0.6)] hover:from-violet-500 hover:to-indigo-400"
          >
            <Send className="h-4 w-4" />
            {sendTestMutation.isPending ? "Sending..." : "Send Test Briefing"}
          </Button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Total Dispatches",
            value: stats.total,
            icon: Inbox,
            ring: "border-indigo-500/35 bg-indigo-500/15 text-indigo-300",
          },
          {
            label: "Delivered",
            value: stats.delivered,
            icon: CheckCircle2,
            ring: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
          },
          {
            label: "Failed / Retry",
            value: stats.failed,
            icon: AlertTriangle,
            ring: "border-rose-500/35 bg-rose-500/15 text-rose-300",
          },
          {
            label: "Daily Briefings",
            value: stats.briefings,
            icon: ShieldCheck,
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

      {/* Delivery Log Card */}
      <section className="rounded-2xl border border-white/10 bg-[#0f1123]/90 p-5 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-400/35 bg-violet-500/15 text-violet-300">
              <Mail className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-white">Delivery Log</h2>
              <p className="text-xs text-slate-400">
                Protected by idempotency keys to prevent duplicate deliveries
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1 text-[11px]">
            {(["all", "sent", "failed"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={cn(
                  "cursor-pointer rounded-lg px-2.5 py-1 capitalize transition",
                  filter === f ? "bg-violet-600 text-white" : "text-slate-400 hover:text-white"
                )}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">
            No emails sent yet. Click &quot;Send Test Briefing&quot; or &quot;Preview Today&apos;s Briefing&quot; above.
          </p>
        ) : (
          <div className="space-y-3">
            {filteredLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#151833]/85 px-4 py-3.5 transition hover:border-violet-400/35 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white truncate">{log.subject}</span>
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                        log.delivery_status === "failed"
                          ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
                          : log.delivery_status.includes("sent")
                            ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                            : "border-white/15 bg-white/5 text-slate-300"
                      )}
                    >
                      {log.delivery_status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    To: <span className="text-slate-300">{log.recipient}</span> · Type:{" "}
                    <span className="text-violet-200">{log.email_type}</span> ·{" "}
                    {formatDateShort(log.sent_at || log.created_at)}{" "}
                    {formatTimeShort(log.sent_at || log.created_at)}
                  </p>
                </div>

                <div className="flex gap-2 shrink-0">
                  {log.html_body && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setPreviewHtml({ subject: log.subject, html: log.html_body! })}
                      className="border-white/15 bg-white/[0.04] hover:bg-white/10"
                    >
                      <Eye className="h-3.5 w-3.5 text-violet-300" />
                      Preview
                    </Button>
                  )}
                  {log.delivery_status === "failed" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => retryMutation.mutate(log.id)}
                      className="border-amber-500/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retry
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <Dialog
        open={Boolean(previewHtml)}
        onClose={() => setPreviewHtml(null)}
        title={previewHtml?.subject || "Email Preview"}
        description="Live rendered HTML email template preview"
      >
        {previewHtml && (
          <iframe
            title="Email Preview"
            srcDoc={previewHtml.html}
            sandbox=""
            className="h-[440px] w-full rounded-xl border border-white/15 bg-white"
          />
        )}
      </Dialog>
    </div>
  );
}
