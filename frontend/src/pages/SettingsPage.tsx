import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Bell,
  Briefcase,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronRight,
  Clock,
  Database,
  Download,
  Globe,
  Layers,
  Link2,
  Mail,
  Moon,
  Palette,
  RefreshCw,
  Save,
  Settings as SettingsIcon,
  Shield,
  Sparkles,
  Sun,
  Trash2,
  Unlink,
  User,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/services/api";

type SettingsTab = "general" | "integrations" | "notifications" | "data" | "appearance";

const TABS: Array<{ id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "general", label: "General", icon: SettingsIcon },
  { id: "integrations", label: "Integrations", icon: Link2 },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "data", label: "Data & Privacy", icon: Shield },
  { id: "appearance", label: "Appearance", icon: Palette },
];

function GoogleEmblem() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
      />
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
      />
    </svg>
  );
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-all duration-200",
        checked
          ? "border-violet-400/60 bg-gradient-to-r from-violet-600 to-indigo-500 shadow-[0_0_16px_rgba(124,58,237,0.55)]"
          : "border-white/15 bg-white/10 hover:bg-white/15"
      )}
    >
      <span
        className={cn(
          "inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform duration-200",
          checked ? "translate-x-5" : "translate-x-1"
        )}
      />
    </button>
  );
}

export function SettingsPage() {
  const { user, preferences, refreshProfile, logout } = useAuth();
  const qc = useQueryClient();

  const [activeTab, setActiveTab] = useState<SettingsTab>("general");
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [timezone, setTimezone] = useState(user?.timezone || "Asia/Colombo");
  const [workStart, setWorkStart] = useState(preferences?.working_hours_start || "09:00");
  const [workEnd, setWorkEnd] = useState(preferences?.working_hours_end || "18:00");
  const [sleepTime, setSleepTime] = useState(preferences?.sleep_time || "22:30");
  const [dailyTime, setDailyTime] = useState(preferences?.daily_email_time || "06:00");
  const [dailyEnabled, setDailyEnabled] = useState(preferences?.daily_email_enabled ?? true);
  const [eveningEnabled, setEveningEnabled] = useState(preferences?.evening_email_enabled ?? false);
  const [weeklyEnabled, setWeeklyEnabled] = useState(preferences?.weekly_report_enabled ?? true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  // Appearance local preferences
  const [accentMode, setAccentMode] = useState<"cosmic" | "midnight" | "aurora">(
    () => (localStorage.getItem("chronos_accent_mode") as "cosmic" | "midnight" | "aurora") || "cosmic"
  );
  const [compactDensity, setCompactDensity] = useState<boolean>(
    () => localStorage.getItem("chronos_compact_density") === "true"
  );

  const syncFromProfile = () => {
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
  };

  useEffect(() => {
    syncFromProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, preferences]);

  const showTempStatus = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(null), 3500);
  };

  const isDirty = useMemo(() => {
    if (!user && !preferences) return false;
    return (
      fullName !== (user?.full_name || "") ||
      timezone !== (user?.timezone || "Asia/Colombo") ||
      workStart !== (preferences?.working_hours_start || "09:00") ||
      workEnd !== (preferences?.working_hours_end || "18:00") ||
      sleepTime !== (preferences?.sleep_time || "22:30") ||
      dailyTime !== (preferences?.daily_email_time || "06:00") ||
      dailyEnabled !== (preferences?.daily_email_enabled ?? true) ||
      eveningEnabled !== (preferences?.evening_email_enabled ?? false) ||
      weeklyEnabled !== (preferences?.weekly_report_enabled ?? true)
    );
  }, [
    user,
    preferences,
    fullName,
    timezone,
    workStart,
    workEnd,
    sleepTime,
    dailyTime,
    dailyEnabled,
    eveningEnabled,
    weeklyEnabled,
  ]);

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
      showTempStatus("Saved successfully!");
    },
  });

  const handleExport = async () => {
    try {
      setExporting(true);
      const data = await apiFetch<Record<string, unknown>>("/settings/export");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "chronos-ai-export.json";
      a.click();
      URL.revokeObjectURL(url);
      showTempStatus("Data export downloaded.");
    } finally {
      setExporting(false);
    }
  };

  const handleResetDefaults = () => {
    setTimezone("Asia/Colombo");
    setWorkStart("09:00");
    setWorkEnd("18:00");
    setSleepTime("22:30");
    setDailyTime("06:00");
    setDailyEnabled(true);
    setEveningEnabled(false);
    setWeeklyEnabled(true);
    showTempStatus("Default preferences restored. Click Save Preferences to persist.");
  };

  const { data: integrations = [] } = useQuery({
    queryKey: ["integrations"],
    queryFn: () =>
      apiFetch<Array<{ provider: string; connection_status: string; external_email?: string }>>(
        "/integrations"
      ),
  });

  const googleIntegration = integrations.find((i) => i.provider === "google");
  const isGoogleConnected = googleIntegration?.connection_status === "connected";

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

  const showProfileCard = activeTab === "general";
  const showNotificationsCard = activeTab === "general" || activeTab === "notifications";
  const showGoogleCard = activeTab === "general" || activeTab === "integrations";
  const showDataCard = activeTab === "general" || activeTab === "data";
  const showAppearanceCard = activeTab === "appearance";

  return (
    <div className="relative space-y-6 pb-8">
      {/* Subtle Top-Right Aurora Header Glow */}
      <div className="pointer-events-none absolute -top-10 -right-8 h-48 w-96 overflow-hidden opacity-65" aria-hidden="true">
        <div className="absolute right-4 top-2 h-32 w-72 rounded-full bg-violet-600/25 blur-3xl" />
        <svg viewBox="0 0 400 140" className="h-full w-full" fill="none">
          <defs>
            <linearGradient id="settingsHeaderWave" x1="0%" y1="50%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#6366f1" stopOpacity="0" />
              <stop offset="45%" stopColor="#8b5cf6" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#c084fc" stopOpacity="0.2" />
            </linearGradient>
          </defs>
          <path
            d="M40 120 C 130 60, 210 130, 310 55 C 350 28, 380 20, 400 22"
            stroke="url(#settingsHeaderWave)"
            strokeWidth="2.5"
          />
          <path
            d="M70 135 C 165 80, 235 140, 335 72 C 365 50, 385 42, 400 44"
            stroke="url(#settingsHeaderWave)"
            strokeWidth="1.5"
            opacity="0.65"
          />
        </svg>
      </div>

      {/* Header */}
      <div className="relative flex flex-col gap-4">
        <div className="flex items-center gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-violet-400/35 bg-gradient-to-br from-violet-600/35 to-indigo-600/25 text-violet-200 shadow-[0_0_24px_rgba(124,58,237,0.35)]">
            <SettingsIcon className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Settings</h1>
            <p className="text-sm text-muted-foreground">
              Configure timezone, working hours, automated emails, and data controls
            </p>
          </div>
        </div>

        {/* Navigation Pill Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-all",
                  active
                    ? "border-violet-400/50 bg-gradient-to-r from-violet-600 to-indigo-500 text-white shadow-[0_8px_22px_-4px_rgba(124,58,237,0.6)]"
                    : "border-white/10 bg-[#121428]/80 text-slate-300 hover:border-violet-400/35 hover:bg-white/[0.06] hover:text-white"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Bento Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
        {/* Card 1: Profile & Schedule Preferences */}
        {showProfileCard && (
          <section className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#0f1123]/90 p-5 sm:p-6 shadow-xl backdrop-blur-md flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-start gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-violet-400/35 bg-violet-500/15 text-violet-300">
                  <User className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Profile &amp; Schedule Preferences
                  </h2>
                  <p className="text-xs text-slate-400">
                    Your profile details and daily schedule configuration
                  </p>
                </div>
              </div>

              {/* Glowing Profile Banner */}
              <div className="relative overflow-hidden rounded-xl border border-violet-400/25 bg-gradient-to-r from-[#1a1740] via-[#271d56] to-[#3a2273] px-4 py-3.5">
                <svg
                  viewBox="0 0 500 90"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
                  aria-hidden="true"
                >
                  <path
                    d="M0 75 C 120 30, 230 90, 360 40 C 425 16, 470 25, 500 35"
                    fill="none"
                    stroke="rgba(196,181,253,0.45)"
                    strokeWidth="1.6"
                  />
                  <path
                    d="M140 85 C 240 45, 340 88, 500 18"
                    fill="none"
                    stroke="rgba(167,139,250,0.35)"
                    strokeWidth="1.2"
                  />
                </svg>
                <div className="relative flex items-center gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-violet-300/40 bg-violet-500/25 text-violet-100">
                    <User className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">Profile</p>
                    <p className="text-xs text-violet-200/80">
                      Basic information used across Chronos AI
                    </p>
                  </div>
                </div>
              </div>

              {/* 2-Column Schedule & Profile Inputs */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="settings-full-name"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300"
                  >
                    <User className="h-3.5 w-3.5 text-violet-300" />
                    Full Name
                  </label>
                  <Input
                    id="settings-full-name"
                    className="h-10"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your full name"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-timezone"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300"
                  >
                    <Globe className="h-3.5 w-3.5 text-violet-300" />
                    Timezone
                  </label>
                  <Select
                    id="settings-timezone"
                    className="h-10"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                  >
                    <option value="Asia/Colombo">Asia/Colombo (UTC+05:30)</option>
                    <option value="UTC">UTC</option>
                    <option value="America/New_York">America/New_York</option>
                    <option value="Europe/London">Europe/London</option>
                    <option value="Asia/Singapore">Asia/Singapore</option>
                  </Select>
                </div>

                <div>
                  <label
                    htmlFor="settings-work-start"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300"
                  >
                    <Briefcase className="h-3.5 w-3.5 text-violet-300" />
                    Working Hours Start
                  </label>
                  <div className="relative">
                    <Clock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-300/80" />
                    <Input
                      id="settings-work-start"
                      type="time"
                      className="h-10 pl-9 [color-scheme:dark]"
                      value={workStart}
                      onChange={(e) => setWorkStart(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="settings-work-end"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300"
                  >
                    <Briefcase className="h-3.5 w-3.5 text-violet-300" />
                    Working Hours End
                  </label>
                  <div className="relative">
                    <Clock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-300/80" />
                    <Input
                      id="settings-work-end"
                      type="time"
                      className="h-10 pl-9 [color-scheme:dark]"
                      value={workEnd}
                      onChange={(e) => setWorkEnd(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="settings-sleep-time"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300"
                  >
                    <Moon className="h-3.5 w-3.5 text-violet-300" />
                    Sleep Time
                  </label>
                  <div className="relative">
                    <Clock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-300/80" />
                    <Input
                      id="settings-sleep-time"
                      type="time"
                      className="h-10 pl-9 [color-scheme:dark]"
                      value={sleepTime}
                      onChange={(e) => setSleepTime(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="settings-daily-time"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300"
                  >
                    <Sun className="h-3.5 w-3.5 text-violet-300" />
                    Daily Briefing Time
                  </label>
                  <div className="relative">
                    <Clock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-300/80" />
                    <Input
                      id="settings-daily-time"
                      type="time"
                      className="h-10 pl-9 [color-scheme:dark]"
                      value={dailyTime}
                      onChange={(e) => setDailyTime(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Card 2: Email Notifications */}
        {showNotificationsCard && (
          <section
            className={cn(
              "rounded-2xl border border-white/10 bg-[#0f1123]/90 p-5 sm:p-6 shadow-xl backdrop-blur-md flex flex-col gap-4",
              activeTab === "general" ? "lg:col-span-5" : "lg:col-span-12"
            )}
          >
            <div className="flex items-start gap-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/35 bg-violet-500/15 text-violet-300">
                <Mail className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-white">Email Notifications</h2>
                <p className="text-xs text-slate-400">
                  Automated updates and productivity summaries
                </p>
              </div>
            </div>

            <div className="flex flex-1 flex-col justify-center gap-3">
              {/* Daily Morning Briefing Email */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#151833]/85 px-4 py-3.5 transition hover:border-violet-400/30">
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-violet-200">
                    <Mail className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-white">Daily Morning Briefing Email</p>
                    <p className="text-xs text-slate-400">Daily plan, top tasks, and focus goals</p>
                  </div>
                </div>
                <ToggleSwitch
                  checked={dailyEnabled}
                  onChange={setDailyEnabled}
                  label="Enable Daily Morning Briefing Email"
                />
              </div>

              {/* Evening Summary Email */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#151833]/85 px-4 py-3.5 transition hover:border-violet-400/30">
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-violet-200">
                    <Layers className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-white">Evening Summary Email</p>
                    <p className="text-xs text-slate-400">
                      Daily progress and tomorrow&apos;s plan (9:00 PM)
                    </p>
                  </div>
                </div>
                <ToggleSwitch
                  checked={eveningEnabled}
                  onChange={setEveningEnabled}
                  label="Enable Evening Summary Email"
                />
              </div>

              {/* Weekly Productivity Report */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#151833]/85 px-4 py-3.5 transition hover:border-violet-400/30">
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-violet-200">
                    <BarChart3 className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-white">Weekly Productivity Report</p>
                    <p className="text-xs text-slate-400">
                      Insights, time usage, and goal progress (Sunday 7:00 PM)
                    </p>
                  </div>
                </div>
                <ToggleSwitch
                  checked={weeklyEnabled}
                  onChange={setWeeklyEnabled}
                  label="Enable Weekly Productivity Report"
                />
              </div>
            </div>
          </section>
        )}

        {/* Card 3: Google Integration (Calendar & Gmail) */}
        {showGoogleCard && (
          <section
            className={cn(
              "rounded-2xl border border-white/10 bg-[#0f1123]/90 p-5 sm:p-6 shadow-xl backdrop-blur-md space-y-4",
              activeTab === "general" ? "lg:col-span-7" : "lg:col-span-12"
            )}
          >
            <div className="flex items-start gap-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                <GoogleEmblem />
              </span>
              <div>
                <h2 className="text-base font-semibold text-white">
                  Google Integration (Calendar &amp; Gmail)
                </h2>
                <p className="text-xs text-slate-400">
                  Connect your Google account to sync calendars and access emails
                </p>
              </div>
            </div>

            <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#151833]/85">
              {/* Calendar Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-indigo-400/25 bg-indigo-500/15 text-indigo-300">
                    <CalendarIcon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-white">Calendar</p>
                    <p className="text-xs text-slate-400">
                      {isGoogleConnected && googleIntegration?.external_email
                        ? `Connected as ${googleIntegration.external_email}`
                        : "Read-only access to view your events"}
                    </p>
                  </div>
                </div>
                <span
                  className={cn(
                    "inline-flex items-center gap-2 rounded-lg border px-3 py-1 text-xs font-medium",
                    isGoogleConnected
                      ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                      : "border-white/10 bg-[#0f1123] text-slate-300"
                  )}
                >
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      isGoogleConnected ? "bg-emerald-400" : "bg-violet-400"
                    )}
                  />
                  {isGoogleConnected ? "Connected" : "Not Connected"}
                </span>
              </div>

              {/* Gmail Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-rose-400/25 bg-rose-500/15 text-rose-300">
                    <Mail className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-white">Gmail</p>
                    <p className="text-xs text-slate-400">
                      Send-only access for automated summaries
                    </p>
                  </div>
                </div>

                {isGoogleConnected ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="border-white/15 bg-white/[0.04] hover:bg-white/10"
                    disabled={disconnectGoogleMutation.isPending}
                    onClick={() => disconnectGoogleMutation.mutate()}
                  >
                    <Unlink className="h-4 w-4" />
                    Disconnect
                  </Button>
                ) : (
                  <Button
                    type="button"
                    disabled={connectGoogleMutation.isPending}
                    onClick={() => connectGoogleMutation.mutate()}
                    className="bg-gradient-to-r from-violet-600 to-indigo-500 text-white shadow-[0_8px_22px_-4px_rgba(124,58,237,0.65)] hover:from-violet-500 hover:to-indigo-400"
                  >
                    <Link2 className="h-4 w-4" />
                    Connect Google
                  </Button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Card 4: Data Management */}
        {showDataCard && (
          <section
            className={cn(
              "rounded-2xl border border-white/10 bg-[#0f1123]/90 p-5 sm:p-6 shadow-xl backdrop-blur-md space-y-4",
              activeTab === "general" ? "lg:col-span-5" : "lg:col-span-12"
            )}
          >
            <div className="flex items-start gap-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/35 bg-violet-500/15 text-violet-300">
                <Database className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-white">Data Management</h2>
                <p className="text-xs text-slate-400">
                  Backup, export, and manage your data
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {/* Export My Data (JSON) */}
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExport()}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#151833]/85 px-4 py-3.5 text-left transition hover:border-violet-400/40 hover:bg-[#191d3d]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-violet-200">
                    <Download className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-white">Export My Data (JSON)</p>
                    <p className="text-xs text-slate-400">
                      Download your schedules, tasks, and settings
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>

              {/* Reset Preferences */}
              <button
                type="button"
                onClick={handleResetDefaults}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#151833]/85 px-4 py-3.5 text-left transition hover:border-violet-400/40 hover:bg-[#191d3d]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-violet-200">
                    <RefreshCw className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-white">Reset Preferences</p>
                    <p className="text-xs text-slate-400">
                      Restore default settings (keeps your data)
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>

              {/* Delete Account Row */}
              {activeTab === "data" && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3.5">
                  <div>
                    <p className="text-sm font-semibold text-rose-300">Danger Zone</p>
                    <p className="text-xs text-rose-200/75">
                      Permanently delete your account and all stored personal data
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={deleteAccountMutation.isPending}
                    onClick={() => {
                      if (window.confirm("Delete your Chronos AI account and all data permanently?")) {
                        deleteAccountMutation.mutate();
                      }
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete Account
                  </Button>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Appearance Tab */}
        {showAppearanceCard && (
          <section className="lg:col-span-12 rounded-2xl border border-white/10 bg-[#0f1123]/90 p-5 sm:p-6 shadow-xl backdrop-blur-md space-y-5">
            <div className="flex items-start gap-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/35 bg-violet-500/15 text-violet-300">
                <Sparkles className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-white">Appearance &amp; Workspace</h2>
                <p className="text-xs text-slate-400">
                  Customize workspace visual tone and layout density
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                {
                  id: "cosmic" as const,
                  title: "Cosmic Violet",
                  desc: "Deep midnight slate with glowing violet accents",
                  swatch: "from-violet-600 to-indigo-500",
                },
                {
                  id: "midnight" as const,
                  title: "Midnight Indigo",
                  desc: "Cool twilight navy with crisp cobalt highlights",
                  swatch: "from-indigo-600 to-cyan-500",
                },
                {
                  id: "aurora" as const,
                  title: "Aurora Dusk",
                  desc: "Soft magenta and violet cosmic gradients",
                  swatch: "from-fuchsia-600 to-violet-500",
                },
              ].map((theme) => {
                const selected = accentMode === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => {
                      setAccentMode(theme.id);
                      localStorage.setItem("chronos_accent_mode", theme.id);
                      showTempStatus(`Theme preset set to ${theme.title}.`);
                    }}
                    className={cn(
                      "cursor-pointer rounded-xl border p-4 text-left transition",
                      selected
                        ? "border-violet-400/60 bg-violet-500/15 shadow-[0_0_24px_rgba(124,58,237,0.25)]"
                        : "border-white/10 bg-[#151833]/80 hover:border-white/20"
                    )}
                  >
                    <div className={cn("mb-3 h-2.5 w-14 rounded-full bg-gradient-to-r", theme.swatch)} />
                    <p className="text-sm font-semibold text-white">{theme.title}</p>
                    <p className="mt-1 text-xs text-slate-400">{theme.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#151833]/85 px-4 py-3.5">
              <div>
                <p className="text-sm font-medium text-white">Compact Workspace Density</p>
                <p className="text-xs text-slate-400">
                  Tighter card padding on calendar and task views
                </p>
              </div>
              <ToggleSwitch
                checked={compactDensity}
                onChange={(next) => {
                  setCompactDensity(next);
                  localStorage.setItem("chronos_compact_density", String(next));
                  showTempStatus(next ? "Compact density enabled." : "Default density enabled.");
                }}
                label="Toggle compact workspace density"
              />
            </div>
          </section>
        )}
      </div>

      {/* Bottom Save / Cancel Footer */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
            className="h-10 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-5 text-white shadow-[0_8px_24px_-4px_rgba(124,58,237,0.65)] hover:from-violet-500 hover:to-indigo-400"
          >
            <Save className="h-4 w-4" />
            {saveMutation.isPending ? "Saving..." : "Save Preferences"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              syncFromProfile();
              showTempStatus("Changes discarded.");
            }}
            className="h-10 rounded-xl border-white/15 bg-[#13152a]/90 px-4 text-slate-200 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
            Cancel
          </Button>

          {activeTab === "general" && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Delete your Chronos AI account and all data permanently?")) {
                  deleteAccountMutation.mutate();
                }
              }}
              className="ml-1 inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-300/80 transition hover:bg-rose-500/15 hover:text-rose-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Account
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <CheckCircle2
            className={cn(
              "h-4 w-4",
              isDirty ? "text-amber-400" : "text-emerald-400"
            )}
          />
          <span className={cn(isDirty ? "text-amber-300" : "text-slate-300")}>
            {statusMessage ||
              (isDirty ? "Unsaved changes — click Save Preferences" : "All changes are saved automatically")}
          </span>
        </div>
      </div>
    </div>
  );
}
