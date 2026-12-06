import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  Bot,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Gift,
  Home,
  Mail,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { ChronosLogo } from "@/components/ChronosLogo";
import { cn } from "@/lib/utils";

interface ManualChapter {
  id: string;
  title: string;
  badge: string;
  summary: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  route: string;
  routeLabel: string;
  highlights: { label: string; detail: string }[];
  proTip: string;
}

const CHAPTERS: ManualChapter[] = [
  {
    id: "overview",
    title: "Welcome to Chronos AI",
    badge: "Step 1 of 5 · Workspace Tour",
    summary:
      "Your Overview dashboard brings today's tasks, schedule timeline, special dates, and AI recommendations into one live command center.",
    icon: Home,
    accent: "text-violet-300 bg-violet-500/20 border-violet-400/35",
    route: "/",
    routeLabel: "Explore Overview",
    highlights: [
      {
        label: "KPI Cards at a Glance",
        detail: "Track today's tasks, scheduled events, upcoming birthdays, and your daily productivity score.",
      },
      {
        label: "Sidebar Navigation",
        detail: "Hover or click the expand icon on the violet left rail to switch between Tasks, Calendar, AI Assistant, and Settings.",
      },
      {
        label: "Quick Theme Switch",
        detail: "Use the Sun/Moon toggle at the bottom of the sidebar anytime to switch between Obsidian Dark and Crisp Light mode.",
      },
    ],
    proTip: "You can reopen this User Manual anytime from the Help (?) button at the bottom of the left sidebar.",
  },
  {
    id: "assistant",
    title: "Command Everything via AI Assistant",
    badge: "Step 2 of 5 · Natural Language Control",
    summary:
      "Instead of filling out multiple forms manually, tell Chronos AI what you need in plain English — even multiple items in a single message.",
    icon: Bot,
    accent: "text-sky-300 bg-sky-500/20 border-sky-400/35",
    route: "/assistant",
    routeLabel: "Open AI Assistant",
    highlights: [
      {
        label: "Multi-Action Prompts",
        detail: "Paste your daily timetable, deadlines, birthdays, and meetings together — Chronos creates and saves every item into your database.",
      },
      {
        label: "Quick Actions & Suggested Prompts",
        detail: "Use the right-hand sidebar buttons (Add Task, Create Event, Add Birthday, Plan My Day) for instant workflows.",
      },
      {
        label: "Instant Preview Cards",
        detail: "View generated timelines inline and jump straight to Calendar or Tasks with one click.",
      },
    ],
    proTip: "Try: \"Schedule Machine Learning study at 8 AM tomorrow, add a task to submit my report by Friday, and save Mother's birthday on Dec 10.\"",
  },
  {
    id: "schedule-tasks",
    title: "Tasks, Calendar & Smart Planning",
    badge: "Step 3 of 5 · Time & Priority Engine",
    summary:
      "Organize deep work with priority levels, view color-coded timelines in Calendar, and regenerate optimized schedules around your free hours.",
    icon: CheckSquare,
    accent: "text-emerald-300 bg-emerald-500/20 border-emerald-400/35",
    route: "/tasks",
    routeLabel: "Go to Tasks",
    highlights: [
      {
        label: "Priority-Scored Tasks",
        detail: "Assign deadlines, durations, and urgency (Critical, High, Medium, Low) so urgent work surfaces automatically.",
      },
      {
        label: "Interactive Calendar",
        detail: "Inspect Month, Week, or Day views, create events directly, or sync with Google Calendar.",
      },
      {
        label: "One-Click Daily Replanning",
        detail: "Visit My Schedule to adjust blocks or regenerate an AI-balanced plan when priorities shift mid-day.",
      },
    ],
    proTip: "Marking tasks complete updates your daily productivity insights in real time.",
  },
  {
    id: "special-dates",
    title: "Special Dates, Contacts & Reminders",
    badge: "Step 4 of 5 · Never Miss Moments",
    summary:
      "Keep birthdays, anniversaries, and custom milestones organized with yearly recurrence and automated advance countdown reminders.",
    icon: Gift,
    accent: "text-pink-300 bg-pink-500/20 border-pink-400/35",
    route: "/special-dates",
    routeLabel: "Manage Special Dates",
    highlights: [
      {
        label: "Yearly Recurrence",
        detail: "Save recurring birthdays and anniversaries (MM-DD or YYYY-MM-DD) once and let Chronos track upcoming countdowns every year.",
      },
      {
        label: "Multi-Day Advance Alerts",
        detail: "Configure reminders 7 days, 1 day, or the morning of any celebration so you always have time to prepare.",
      },
      {
        label: "Contacts & Memory",
        detail: "Link important relationships in Contacts and store personal preferences in Memory for personalized AI suggestions.",
      },
    ],
    proTip: "Every saved birthday automatically triggers countdown cards on your Overview dashboard.",
  },
  {
    id: "emails-settings",
    title: "Automated Email Briefings & Settings",
    badge: "Step 5 of 5 · Daily Autonomy",
    summary:
      "Receive morning email briefings with your tasks, schedule, and upcoming special dates directly in your inbox, plus customize timezone & cadence.",
    icon: Mail,
    accent: "text-amber-300 bg-amber-500/20 border-amber-400/35",
    route: "/settings",
    routeLabel: "Configure Settings",
    highlights: [
      {
        label: "Daily Email Briefings",
        detail: "Set your preferred morning delivery time and timezone in Settings; inspect sent briefings anytime in Email History.",
      },
      {
        label: "Test Email Delivery",
        detail: "Trigger a test briefing from Email History or Settings to verify your SMTP inbox delivery immediately.",
      },
      {
        label: "Full Account Control",
        detail: "Update your profile name, working hours, notification rules, and dark/light theme preferences anytime.",
      },
    ],
    proTip: "Check your Spam/Promotions folder if it's your first briefing and mark Chronos AI as Not Spam so future alerts land in Primary.",
  },
];

interface UserManualModalProps {
  open: boolean;
  userName?: string | null;
  onClose: (dontShowAgain: boolean) => void;
}

export function UserManualModal({ open, userName, onClose }: UserManualModalProps) {
  const navigate = useNavigate();
  const [stepIndex, setStepIndex] = useState(0);
  const [dontShowAgain, setDontShowAgain] = useState(true);

  useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open]);

  if (!open) return null;

  const chapter = CHAPTERS[stepIndex];
  const ChapterIcon = chapter.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === CHAPTERS.length - 1;
  const firstName = userName?.trim().split(" ")[0] || "there";

  const handleClose = () => onClose(dontShowAgain);

  const handleGoToFeature = () => {
    onClose(dontShowAgain);
    navigate(chapter.route);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-manual-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-sm"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-violet-500/35 bg-[#0c0d1b] text-slate-100 shadow-[0_24px_80px_rgba(88,28,135,0.45)]">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#101225] px-5 py-4">
          <div className="flex items-center gap-3">
            <ChronosLogo size="sm" showText={false} lightText />
            <div>
              <div className="flex items-center gap-2">
                <h2 id="user-manual-title" className="text-base font-bold text-white sm:text-lg">
                  Chronos AI User Manual
                </h2>
                <span className="hidden rounded-full border border-violet-400/30 bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-medium text-violet-200 sm:inline-flex">
                  Quick-Start Guide
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Welcome, {firstName}! Learn how to get the most out of your AI assistant in 1 minute.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close user manual"
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body Layout: Sidebar Chapters + Active Chapter Detail */}
        <div className="grid flex-1 overflow-y-auto md:grid-cols-[240px_1fr]">
          {/* Chapter Index */}
          <aside className="border-b border-white/10 bg-[#090a16] p-3 md:border-b-0 md:border-r">
            <p className="mb-2 flex items-center gap-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <BookOpen className="h-3.5 w-3.5 text-violet-400" /> Chapters
            </p>
            <div className="flex gap-1.5 overflow-x-auto pb-1 md:flex-col md:gap-1 md:overflow-visible md:pb-0">
              {CHAPTERS.map((item, idx) => {
                const Icon = item.icon;
                const active = idx === stepIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStepIndex(idx)}
                    className={cn(
                      "flex shrink-0 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition md:w-full",
                      active
                        ? "bg-violet-600/25 text-white ring-1 ring-violet-400/45"
                        : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                    )}
                  >
                    <Icon className={cn("h-4 w-4 shrink-0", active ? "text-violet-300" : "text-slate-400")} />
                    <span className="truncate">
                      {idx + 1}. {item.title.replace(/^Welcome to /, "")}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Active Chapter Details */}
          <div className="flex flex-col justify-between p-5 sm:p-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-3 py-1 text-[11px] font-semibold text-indigo-200">
                  {chapter.badge}
                </span>
                <button
                  type="button"
                  onClick={handleGoToFeature}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-sky-300 transition hover:border-sky-400/40 hover:bg-sky-500/10"
                >
                  {chapter.routeLabel} <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-4 flex items-start gap-3.5">
                <div className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border", chapter.accent)}>
                  <ChapterIcon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-white">{chapter.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-300">{chapter.summary}</p>
                </div>
              </div>

              {/* Key Feature Breakdown */}
              <div className="mt-5 space-y-2.5">
                {chapter.highlights.map((h) => (
                  <div
                    key={h.label}
                    className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#13152a]/85 p-3.5"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <div>
                      <p className="text-xs font-semibold text-white sm:text-sm">{h.label}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{h.detail}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Pro Tip Box */}
              <div className="mt-4 rounded-xl border border-violet-500/30 bg-gradient-to-r from-violet-950/60 to-indigo-950/50 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-violet-200">
                  <Sparkles className="h-3.5 w-3.5 text-violet-300" /> Pro Tip
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">{chapter.proTip}</p>
              </div>
            </div>

            {/* Quick Nav Shortcuts */}
            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 text-[11px] text-slate-400">
              <span className="flex items-center gap-1">
                <CalendarDays className="h-3.5 w-3.5 text-sky-400" /> Calendar
              </span>
              <span>·</span>
              <span className="flex items-center gap-1">
                <Bell className="h-3.5 w-3.5 text-pink-400" /> Reminders
              </span>
              <span>·</span>
              <span className="flex items-center gap-1">
                <Settings className="h-3.5 w-3.5 text-violet-400" /> Settings
              </span>
            </div>
          </div>
        </div>

        {/* Footer Navigation Controls */}
        <div className="flex flex-col gap-3 border-t border-white/10 bg-[#101225] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300 select-none">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="h-4 w-4 rounded border-white/25 bg-[#090a16] accent-violet-500"
            />
            Don&apos;t show automatically on next login
          </label>

          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <button
              type="button"
              onClick={handleClose}
              className="cursor-pointer rounded-xl px-3 py-2 text-xs font-medium text-slate-400 hover:bg-white/10 hover:text-white"
            >
              Skip Tour
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isFirst}
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </button>

              {isLast ? (
                <button
                  type="button"
                  onClick={handleClose}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-600 to-purple-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-violet-600/30 hover:brightness-110"
                >
                  Finish &amp; Get Started <CheckCircle2 className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStepIndex((i) => Math.min(CHAPTERS.length - 1, i + 1))}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-600 to-purple-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-violet-600/30 hover:brightness-110"
                >
                  Next <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
