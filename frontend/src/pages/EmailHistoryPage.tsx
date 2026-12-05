import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Mail, RefreshCw, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { formatDateShort, formatTimeShort } from "@/lib/utils";
import { apiFetch } from "@/services/api";
import type { EmailLog } from "@/types";

export function EmailHistoryPage() {
  const qc = useQueryClient();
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Email History</h1>
          <p className="text-sm text-muted-foreground">
            Daily briefings, evening summaries, weekly reports, and live HTML preview
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void handlePreviewLive()}>
            <Eye className="h-4 w-4" />
            Preview Today's Briefing
          </Button>
          <Button onClick={() => sendTestMutation.mutate()} disabled={sendTestMutation.isPending}>
            <Send className="h-4 w-4" />
            {sendTestMutation.isPending ? "Sending..." : "Send Test Briefing"}
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Mail className="h-4 w-4 text-primary" />
            Delivery Log
          </CardTitle>
          <CardDescription>Protected by idempotency keys to prevent duplicate deliveries</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {logs.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No emails sent yet. Click "Send Test Briefing" or "Preview Today's Briefing" above.
            </p>
          ) : (
            logs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col gap-3 rounded-lg border border-border p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium truncate">{log.subject}</span>
                    <Badge
                      variant={
                        log.delivery_status === "failed"
                          ? "critical"
                          : log.delivery_status.includes("sent")
                            ? "success"
                            : "secondary"
                      }
                    >
                      {log.delivery_status}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    To: {log.recipient} · Type: {log.email_type} ·{" "}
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
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Preview
                    </Button>
                  )}
                  {log.delivery_status === "failed" && (
                    <Button size="sm" variant="secondary" onClick={() => retryMutation.mutate(log.id)}>
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retry
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(previewHtml)}
        onClose={() => setPreviewHtml(null)}
        title={previewHtml?.subject || "Email Preview"}
      >
        {previewHtml && (
          <iframe
            title="Email Preview"
            srcDoc={previewHtml.html}
            sandbox=""
            className="h-[460px] w-full rounded-lg border border-border bg-white"
          />
        )}
      </Dialog>
    </div>
  );
}
