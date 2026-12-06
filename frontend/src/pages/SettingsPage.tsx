import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Link2, Save, Trash2, Unlink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { apiFetch } from "@/services/api";

export function SettingsPage() {
  const { user, preferences, refreshProfile, logout } = useAuth();
  const qc = useQueryClient();
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [timezone, setTimezone] = useState(user?.timezone || "Asia/Colombo");
  const [workStart, setWorkStart] = useState(preferences?.working_hours_start || "09:00");
  const [workEnd, setWorkEnd] = useState(preferences?.working_hours_end || "18:00");
  const [sleepTime, setSleepTime] = useState(preferences?.sleep_time || "22:30");
  const [dailyTime, setDailyTime] = useState(preferences?.daily_email_time || "06:00");
  const [dailyEnabled, setDailyEnabled] = useState(preferences?.daily_email_enabled ?? true);
  const [eveningEnabled, setEveningEnabled] = useState(preferences?.evening_email_enabled ?? false);
  const [weeklyEnabled, setWeeklyEnabled] = useState(preferences?.weekly_report_enabled ?? true);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name);
      setTimezone(user.timezone);
    }
    if (preferences) {
      setWorkStart(preferences.working_hours_start);
      setWorkEnd(preferences.working_hours_end);
      setSleepTime(preferences.sleep_time);
      setDailyTime(preferences.daily_email_time);
      setDailyEnabled(preferences.daily_email_enabled);
      setEveningEnabled(preferences.evening_email_enabled);
      setWeeklyEnabled(preferences.weekly_report_enabled);
    }
  }, [user, preferences]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch("/settings", {
        method: "PATCH",
        body: JSON.stringify({
          full_name: fullName,
          timezone,
          working_hours_start: workStart,
          working_hours_end: workEnd,
          sleep_time: sleepTime,
          daily_email_time: dailyTime,
          daily_email_enabled: dailyEnabled,
          evening_email_enabled: eveningEnabled,
          weekly_report_enabled: weeklyEnabled,
        }),
      }),
    onSuccess: async () => {
      await refreshProfile();
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    },
  });

  const handleExport = async () => {
    const data = await apiFetch<Record<string, unknown>>("/settings/export");
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "chronos-ai-export.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const { data: integrations = [] } = useQuery({
    queryKey: ["integrations"],
    queryFn: () =>
      apiFetch<Array<{ provider: string; connection_status: string; external_email?: string }>>(
        "/integrations"
      ),
  });

  const googleIntegration = integrations.find((i) => i.provider === "google");

  const connectGoogleMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ mode: string; authorization_url?: string | null }>("/integrations/google/connect", {
        method: "POST",
      }),
    onSuccess: (res) => {
      if (res.authorization_url) {
        window.location.href = res.authorization_url;
      } else {
        void qc.invalidateQueries({ queryKey: ["integrations"] });
      }
    },
  });

  const disconnectGoogleMutation = useMutation({
    mutationFn: () => apiFetch("/integrations/google/disconnect", { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["integrations"] }),
  });

  const deleteAccountMutation = useMutation({
    mutationFn: () => apiFetch("/settings/account", { method: "DELETE" }),
    onSuccess: () => void logout(),
  });

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Configure timezone, working hours, automated emails, and data controls
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Profile &amp; Schedule Preferences</CardTitle>
          <CardDescription>Persisted across restarts and used by the Planning Agent</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Full Name</label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Timezone</label>
              <Select value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                <option value="Asia/Colombo">Asia/Colombo (UTC+05:30)</option>
                <option value="UTC">UTC</option>
                <option value="America/New_York">America/New_York</option>
                <option value="Europe/London">Europe/London</option>
                <option value="Asia/Singapore">Asia/Singapore</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Working Hours Start
              </label>
              <Input type="time" value={workStart} onChange={(e) => setWorkStart(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Working Hours End
              </label>
              <Input type="time" value={workEnd} onChange={(e) => setWorkEnd(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Sleep Time</label>
              <Input type="time" value={sleepTime} onChange={(e) => setSleepTime(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Daily Briefing Time
              </label>
              <Input type="time" value={dailyTime} onChange={(e) => setDailyTime(e.target.value)} />
            </div>
          </div>

          <div className="space-y-2 pt-2 text-sm">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={dailyEnabled}
                onChange={(e) => setDailyEnabled(e.target.checked)}
              />
              <span>Enable Daily Morning Briefing Email</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={eveningEnabled}
                onChange={(e) => setEveningEnabled(e.target.checked)}
              />
              <span>Enable Evening Summary Email (9:00 PM)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={weeklyEnabled}
                onChange={(e) => setWeeklyEnabled(e.target.checked)}
              />
              <span>Enable Weekly Productivity Report (Sunday 7:00 PM)</span>
            </label>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
              <Save className="h-4 w-4" />
              {saveMutation.isPending ? "Saving..." : "Save Preferences"}
            </Button>
            <Button type="button" variant="outline" onClick={() => void handleExport()}>
              <Download className="h-4 w-4" />
              Export My Data (JSON)
            </Button>
            {savedNotice && <span className="text-xs text-emerald-400">Saved successfully!</span>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Google Integration (Calendar &amp; Gmail)</CardTitle>
          <CardDescription>
            Encrypted OAuth 2.0 token storage with minimal read-only calendar + send-only Gmail scopes
          </CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-medium text-sm">Google Account</span>
              <Badge
                variant={
                  googleIntegration?.connection_status === "connected" ? "success" : "secondary"
                }
              >
                {googleIntegration?.connection_status || "disconnected"}
              </Badge>
            </div>
            {googleIntegration?.external_email && (
              <p className="text-xs text-muted-foreground">{googleIntegration.external_email}</p>
            )}
          </div>
          {googleIntegration?.connection_status === "connected" ? (
            <Button variant="outline" onClick={() => disconnectGoogleMutation.mutate()}>
              <Unlink className="h-4 w-4" />
              Disconnect
            </Button>
          ) : (
            <Button onClick={() => connectGoogleMutation.mutate()}>
              <Link2 className="h-4 w-4" />
              Connect Google
            </Button>
          )}
        </CardContent>
      </Card>

      <Card className="border-red-500/30">
        <CardHeader>
          <CardTitle className="text-red-400">Danger Zone</CardTitle>
          <CardDescription>Permanently delete your account and all stored personal data</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant="destructive"
            onClick={() => {
              if (window.confirm("Delete your Chronos AI account and all data permanently?")) {
                deleteAccountMutation.mutate();
              }
            }}
          >
            <Trash2 className="h-4 w-4" />
            Delete Account
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
