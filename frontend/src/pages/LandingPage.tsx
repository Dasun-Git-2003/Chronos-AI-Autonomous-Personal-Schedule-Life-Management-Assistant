import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  Bell,
  Bot,
  Cake,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  CheckSquare,
  Clock,
  Heart,
  LayoutDashboard,
  Mail,
  Play,
  Settings,
  Sparkles,
  Target,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

interface FeatureItem {
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  glow: string;
}

const FEATURES: FeatureItem[] = [
  {
    title: "Smart Scheduling",
    description: "AI plans your day and finds the best time slots.",
    icon: Calendar,
    accent: "text-indigo-300 border-indigo-500/35 bg-indigo-500/15",
    glow: "group-hover:border-indigo-400/50",
  },
  {
    title: "Task Management",
    description: "Create, organize and prioritize your tasks.",
    icon: CheckSquare,
    accent: "text-sky-300 border-sky-500/35 bg-sky-500/15",
    glow: "group-hover:border-sky-400/50",
  },
  {
    title: "Birthdays & Anniversaries",
    description: "Never miss important dates and celebrations.",
    icon: Cake,
    accent: "text-pink-300 border-pink-500/35 bg-pink-500/15",
    glow: "group-hover:border-pink-400/50",
  },
  {
    title: "Automated Emails",
    description: "Get daily briefings, reminders and weekly reports.",
    icon: Mail,
    accent: "text-violet-300 border-violet-500/35 bg-violet-500/15",
    glow: "group-hover:border-violet-400/50",
  },
  {
    title: "Productivity Insights",
    description: "Track your progress and get personalized tips.",
    icon: BarChart3,
    accent: "text-purple-300 border-purple-500/35 bg-purple-500/15",
    glow: "group-hover:border-purple-400/50",
  },
  {
    title: "AI Assistant",
    description: "Manage your life with simple, natural commands.",
    icon: Zap,
    accent: "text-fuchsia-300 border-fuchsia-500/35 bg-fuchsia-500/15",
    glow: "group-hover:border-fuchsia-400/50",
  },
];

const HERO_BULLETS = [
  "AI Scheduling",
  "Task Management",
  "Birthdays & Anniversaries",
  "Daily Email Briefings",
];

const PREVIEW_NAV = [
  { label: "Overview", icon: LayoutDashboard, active: true },
  { label: "AI Assistant", icon: Bot, active: false },
  { label: "My Schedule", icon: Clock, active: false },
  { label: "Calendar", icon: CalendarDays, active: false },
  { label: "Tasks", icon: CheckSquare, active: false },
  { label: "Special Dates", icon: Cake, active: false },
  { label: "Contacts", icon: Users, active: false },
  { label: "Reminders", icon: Bell, active: false },
  { label: "Goals", icon: Target, active: false },
  { label: "Analytics", icon: BarChart3, active: false },
  { label: "Settings", icon: Settings, active: false },
];

const PREVIEW_SCHEDULE = [
  { time: "6:00 AM", title: "Morning routine", bar: "bg-indigo-400", done: true },
  { time: "8:00 AM", title: "Machine Learning studies", bar: "bg-sky-400", done: false },
  { time: "10:00 AM", title: "AI project development", bar: "bg-violet-400", done: false },
  { time: "12:30 PM", title: "Lunch break", bar: "bg-amber-400", done: false },
  { time: "2:00 PM", title: "Team meeting", bar: "bg-emerald-400", done: false },
  { time: "4:00 PM", title: "Computer Vision course", bar: "bg-cyan-400", done: false },
  { time: "8:00 PM", title: "English speaking practice", bar: "bg-pink-400", done: false },
];

const PREVIEW_SPECIAL_DATES = [
  {
    title: "Mother's Birthday",
    date: "Dec 10, 2026",
    badge: "3 days left",
    icon: Cake,
    iconColor: "text-pink-400 bg-pink-500/15",
  },
  {
    title: "Parents' Anniversary",
    date: "Dec 20, 2026",
    badge: "13 days left",
    icon: Heart,
    iconColor: "text-violet-300 bg-violet-500/15",
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Capture Your Priorities Naturally",
    description:
      "Type goals, deadlines, recurring classes, or upcoming family birthdays in plain English — or import directly from Google Calendar.",
  },
  {
    step: "02",
    title: "Autonomous AI Schedules Your Day",
    description:
      "Chronos AI resolves conflicts, groups deep work blocks during peak energy hours, and prepares smart suggestions before your morning starts.",
  },
  {
    step: "03",
    title: "Stay Ahead with Briefings & Alerts",
    description:
      "Wake up to an actionable SMTP daily briefing email, get advance birthday nudges, and adapt plans instantaneously through chat.",
  },
];

const PRICING_TIERS = [
  {
    name: "Starter",
    price: "\$0",
    period: "/month",
    subtitle: "Essential personal planning & reminders",
    highlighted: false,
    cta: "Start Free",
    items: [
      "AI chat scheduling & daily timetable",
      "Unlimited tasks & deadlines",
      "Up to 25 special dates & birthday reminders",
      "Daily morning email briefing",
    ],
  },
  {
    name: "Pro Autonomous",
    price: "\$12",
    period: "/month",
    subtitle: "Full autonomous assistant & analytics",
    highlighted: true,
    cta: "Get Started Free",
    items: [
      "Everything in Starter",
      "Two-way Google Calendar sync",
      "Unlimited special dates, gifts & contacts",
      "Weekly AI productivity insights & coaching",
    ],
  },
  {
    name: "Executive",
    price: "\$29",
    period: "/month",
    subtitle: "Multi-timezone coordination & priority AI",
    highlighted: false,
    cta: "Start Trial",
    items: [
      "Everything in Pro Autonomous",
      "Priority Gemini 3.5 reasoning engine",
      "Custom automation rules & escalation",
      "Dedicated family & executive shared views",
    ],
  },
];

const NAV_LINKS = [
  { label: "Home", href: "#home", active: true },
  { label: "Features", href: "#features", active: false },
  { label: "How It Works", href: "#how-it-works", active: false },
  { label: "Pricing", href: "#pricing", active: false },
  { label: "About", href: "#about", active: false },
];

export function ChronosOrb({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <span className={`relative inline-flex items-center justify-center ${className}`}>
      <span className="absolute inset-0 rounded-full bg-gradient-to-tr from-violet-500 via-sky-400 to-indigo-500 blur-[4px] opacity-80" />
      <span className="relative h-full w-full rounded-full bg-[#090a17] p-[2.5px] ring-1 ring-white/15">
        <span className="block h-full w-full rounded-full border-[2.5px] border-sky-400/90 shadow-[inset_0_0_8px_rgba(124,58,237,0.9)]" />
      </span>
    </span>
  );
}

export function LandingPage() {
  const navigate = useNavigate();
  const { devLogin } = useAuth();
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  const handleLaunchDemo = async () => {
    setDemoError(null);
    setDemoLoading(true);
    try {
      await devLogin("alex.mercer@example.com", "Alex Mercer");
      navigate("/");
    } catch (err) {
      setDemoError(err instanceof Error ? err.message : "Demo workspace unavailable");
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div
      id="home"
      className="relative min-h-screen overflow-x-hidden bg-[#060711] text-slate-100 selection:bg-violet-500/40 selection:text-white"
    >
      {/* Ambient Space & Aurora Backdrop */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div
          className="absolute -top-40 left-[-10%] h-[520px] w-[520px] rounded-full opacity-35 blur-[130px]"
          style={{ background: "radial-gradient(circle, #6d28d9 0%, transparent 70%)" }}
        />
        <div
          className="absolute top-12 right-[-5%] h-[580px] w-[620px] rounded-full opacity-30 blur-[140px]"
          style={{ background: "radial-gradient(circle, #3b82f6 0%, #7c3aed 45%, transparent 75%)" }}
        />
        <div
          className="absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              "radial-gradient(1px 1px at 14% 22%, rgba(255,255,255,0.6), transparent), radial-gradient(1px 1px at 38% 12%, rgba(186,230,253,0.65), transparent), radial-gradient(1px 1px at 72% 18%, rgba(255,255,255,0.55), transparent), radial-gradient(1.5px 1.5px at 88% 36%, rgba(196,181,253,0.7), transparent), radial-gradient(1px 1px at 26% 62%, rgba(255,255,255,0.45), transparent), radial-gradient(1px 1px at 64% 74%, rgba(147,197,253,0.55), transparent)",
          }}
        />
      </div>

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#070814]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <a href="#home" className="flex items-center gap-2.5">
            <ChronosOrb className="h-7 w-7" />
            <span className="text-lg font-bold tracking-tight text-white">Chronos AI</span>
          </a>

          <nav className="hidden items-center gap-7 text-sm font-medium md:flex">
            {NAV_LINKS.map((item) => (
              <a
                key={item.label}
                href={item.href}
                className={
                  item.active
                    ? "relative py-1 text-white after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:rounded-full after:bg-gradient-to-r after:from-sky-400 after:to-violet-500"
                    : "py-1 text-slate-300 transition-colors hover:text-white"
                }
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              to="/login"
              className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-slate-100 transition hover:border-white/30 hover:bg-white/10"
            >
              Log In
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-[0_0_24px_rgba(124,58,237,0.45)] transition hover:brightness-110"
              style={{
                background: "linear-gradient(90deg, #6366f1 0%, #7c3aed 55%, #9333ea 100%)",
              }}
            >
              Get Started <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="relative z-10">
        <section className="relative mx-auto max-w-7xl px-4 pb-14 pt-10 sm:px-6 lg:px-8 lg:pb-20 lg:pt-14">
          <div className="grid items-center gap-10 lg:grid-cols-[1.02fr_1.18fr] lg:gap-8">
            {/* Hero Left Copy */}
            <div>
              <div className="inline-flex items-center rounded-full border border-indigo-400/30 bg-indigo-500/15 px-3.5 py-1 text-xs font-medium text-indigo-200 backdrop-blur-sm">
                Your AI Personal Assistant
              </div>

              <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[54px]">
                Manage Your Time, Tasks and Life with{" "}
                <span className="bg-gradient-to-r from-sky-400 via-indigo-400 to-violet-400 bg-clip-text text-transparent">
                  Chronos AI
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                An intelligent, autonomous assistant that plans your schedule, reminds important
                dates, manages tasks, and keeps you productive — so you never miss what matters.
              </p>

              {/* CTA Buttons */}
              <div className="mt-7 flex flex-wrap items-center gap-3.5">
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-white shadow-[0_8px_32px_rgba(124,58,237,0.48)] transition hover:scale-[1.01] hover:brightness-110"
                  style={{
                    background: "linear-gradient(90deg, #6366f1 0%, #7c3aed 55%, #9333ea 100%)",
                  }}
                >
                  Get Started for Free <ArrowRight className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => setDemoModalOpen(true)}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-100 backdrop-blur-sm transition hover:border-white/30 hover:bg-white/10"
                >
                  <Play className="h-4 w-4 fill-slate-200 text-slate-200" />
                  Watch Demo
                </button>
              </div>

              {/* 2x2 Feature Highlights */}
              <div className="mt-7 grid max-w-md grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
                {HERO_BULLETS.map((bullet) => (
                  <div key={bullet} className="flex items-center gap-2.5 text-sm text-slate-300">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-500/20 text-violet-300 ring-1 ring-violet-400/35">
                      <Check className="h-3 w-3" />
                    </span>
                    <span>{bullet}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Hero Right Tilted Interactive Dashboard Preview */}
            <div className="relative lg:pl-4" style={{ perspective: "1400px" }}>
              {/* Violet Backlight Glow */}
              <div
                aria-hidden="true"
                className="absolute -inset-4 rounded-3xl opacity-55 blur-2xl"
                style={{
                  background:
                    "linear-gradient(135deg, rgba(56,189,248,0.28) 0%, rgba(124,58,237,0.45) 55%, rgba(168,85,247,0.3) 100%)",
                }}
              />

              <div
                className="relative overflow-hidden rounded-2xl border border-violet-400/45 bg-[#0c0d1b]/95 shadow-[0_24px_80px_rgba(79,70,229,0.38)] backdrop-blur-xl transition-transform duration-500 lg:[transform:rotateY(-7deg)_rotateX(2deg)] lg:hover:[transform:rotateY(-2deg)_rotateX(0deg)]"
              >
                <div className="grid grid-cols-1 sm:grid-cols-[136px_1fr]">
                  {/* Mock Mini Sidebar */}
                  <aside className="hidden border-r border-white/10 bg-[#0f1021]/90 p-3 sm:flex sm:flex-col">
                    <div className="mb-3 flex items-center gap-2 px-1.5">
                      <ChronosOrb className="h-4 w-4" />
                      <span className="text-[11px] font-bold text-white">Chronos AI</span>
                    </div>
                    <div className="space-y-0.5">
                      {PREVIEW_NAV.map((item) => {
                        const Icon = item.icon;
                        return (
                          <div
                            key={item.label}
                            className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-[10px] font-medium ${
                              item.active
                                ? "bg-violet-600/35 text-white ring-1 ring-violet-400/40"
                                : "text-slate-400"
                            }`}
                          >
                            <Icon className="h-3 w-3 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </aside>

                  {/* Mock Dashboard Body */}
                  <div className="p-4 sm:p-5">
                    {/* Dashboard Greeting Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-white sm:text-base">
                          Good Morning, Demo! 👋
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Here&apos;s your plan for today — Monday, Dec 7, 2026
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-300">
                          <Bell className="h-3.5 w-3.5" />
                        </span>
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-indigo-400 to-violet-500 text-[10px] font-bold text-white ring-2 ring-violet-400/30">
                          D
                        </span>
                      </div>
                    </div>

                    {/* 4 KPI Strip */}
                    <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div className="rounded-xl border border-white/10 bg-[#14162b]/90 p-2.5">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-500/20 text-violet-300">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          </span>
                          <div>
                            <p className="text-sm font-bold leading-none text-white">7</p>
                            <p className="mt-0.5 text-[9px] text-slate-400">Today&apos;s Tasks</p>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#14162b]/90 p-2.5">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-sky-500/20 text-sky-300">
                            <Calendar className="h-3.5 w-3.5" />
                          </span>
                          <div>
                            <p className="text-sm font-bold leading-none text-white">3</p>
                            <p className="mt-0.5 text-[9px] text-slate-400">Events</p>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#14162b]/90 p-2.5">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-pink-500/20 text-pink-300">
                            <Cake className="h-3.5 w-3.5" />
                          </span>
                          <div>
                            <p className="text-sm font-bold leading-none text-white">2</p>
                            <p className="mt-0.5 text-[9px] text-slate-400">Upcoming Birthdays</p>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#14162b]/90 p-2.5">
                        <div className="flex items-center gap-2">
                          <svg viewBox="0 0 36 36" className="h-7 w-7 shrink-0 -rotate-90">
                            <circle
                              cx="18"
                              cy="18"
                              r="14"
                              fill="none"
                              stroke="rgba(255,255,255,0.1)"
                              strokeWidth="4"
                            />
                            <circle
                              cx="18"
                              cy="18"
                              r="14"
                              fill="none"
                              stroke="#22c55e"
                              strokeWidth="4"
                              strokeDasharray="88"
                              strokeDashoffset="14"
                              strokeLinecap="round"
                            />
                          </svg>
                          <div>
                            <p className="text-sm font-bold leading-none text-white">85%</p>
                            <p className="mt-0.5 text-[9px] text-slate-400">Productivity</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Preview Main Columns */}
                    <div className="mt-3.5 grid gap-3 md:grid-cols-[1.22fr_0.92fr]">
                      {/* Today's Schedule */}
                      <div className="rounded-xl border border-white/10 bg-[#131528]/90 p-3">
                        <p className="mb-2 text-xs font-semibold text-white">Today&apos;s Schedule</p>
                        <div className="space-y-1.5">
                          {PREVIEW_SCHEDULE.map((row) => (
                            <div
                              key={row.time}
                              className="flex items-center justify-between gap-2 rounded-lg border border-white/5 bg-white/[0.03] px-2 py-1"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <span className={`h-3.5 w-1 shrink-0 rounded-full ${row.bar}`} />
                                <span className="w-12 shrink-0 font-mono text-[10px] text-slate-400">
                                  {row.time}
                                </span>
                                <span className="truncate text-[10.5px] font-medium text-slate-200">
                                  {row.title}
                                </span>
                              </div>
                              {row.done && (
                                <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                                  <Check className="h-2.5 w-2.5" />
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Upcoming Special Dates + AI Suggestion */}
                      <div className="flex flex-col gap-3">
                        <div className="rounded-xl border border-white/10 bg-[#131528]/90 p-3">
                          <p className="mb-2 text-xs font-semibold text-white">
                            Upcoming Special Dates
                          </p>
                          <div className="space-y-2">
                            {PREVIEW_SPECIAL_DATES.map((sd) => {
                              const Icon = sd.icon;
                              return (
                                <div
                                  key={sd.title}
                                  className="flex items-center justify-between gap-2 rounded-lg border border-white/5 bg-white/[0.03] px-2.5 py-2"
                                >
                                  <div className="flex min-w-0 items-center gap-2">
                                    <span
                                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${sd.iconColor}`}
                                    >
                                      <Icon className="h-3 w-3" />
                                    </span>
                                    <div className="min-w-0">
                                      <p className="truncate text-[10.5px] font-medium text-white">
                                        {sd.title}
                                      </p>
                                      <p className="text-[9px] text-slate-400">{sd.date}</p>
                                    </div>
                                  </div>
                                  <span className="shrink-0 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
                                    {sd.badge}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="rounded-xl border border-violet-500/30 bg-gradient-to-br from-violet-950/60 to-[#14162c] p-3">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                            <Sparkles className="h-3.5 w-3.5 text-violet-300" />
                            AI Suggestion
                          </div>
                          <p className="mt-1.5 text-[10.5px] leading-relaxed text-slate-300">
                            Focus on completing your ML assignment tomorrow. You have a free
                            2-hour slot at 3 PM.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Flowing Aurora Wave Separator */}
          <div className="pointer-events-none relative -mx-4 mt-8 overflow-hidden sm:-mx-6 lg:-mx-8">
            <svg
              viewBox="0 0 1440 120"
              preserveAspectRatio="none"
              className="h-16 w-full sm:h-24"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="landingWaveGlow" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.12" />
                  <stop offset="40%" stopColor="#7c3aed" stopOpacity="0.32" />
                  <stop offset="75%" stopColor="#38bdf8" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity="0.1" />
                </linearGradient>
              </defs>
              <path
                d="M0,70 C240,20 420,105 720,60 C980,22 1220,90 1440,40 L1440,120 L0,120 Z"
                fill="url(#landingWaveGlow)"
              />
            </svg>
          </div>
        </section>

        {/* Features Section */}
        <section
          id="features"
          className="relative border-t border-white/5 bg-[#070814]/90 py-14 sm:py-16"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Everything You Need, in One Intelligent{" "}
                <span className="text-violet-300">Assistant</span>
              </h2>
              <p className="mt-2.5 text-sm text-slate-400 sm:text-base">
                A complete productivity and life management suite, powered by AI.
              </p>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-6">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={feature.title}
                    className={`group rounded-2xl border border-white/10 bg-[#0d0f20]/90 p-5 transition duration-200 hover:-translate-y-0.5 ${feature.glow}`}
                  >
                    <div
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${feature.accent}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-sm font-semibold text-white">{feature.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                      {feature.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section id="how-it-works" className="border-t border-white/5 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="text-xs font-semibold uppercase tracking-widest text-violet-400">
                How It Works
              </span>
              <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
                From Scattered Plans to Autonomous Clarity
              </h2>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {HOW_IT_WORKS_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-2xl border border-white/10 bg-[#0d0f20]/80 p-6"
                >
                  <span className="font-mono text-xs font-bold text-sky-400">{item.step}</span>
                  <h3 className="mt-2 text-base font-semibold text-white">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section id="pricing" className="border-t border-white/5 bg-[#080917] py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="text-xs font-semibold uppercase tracking-widest text-sky-400">
                Simple Pricing
              </span>
              <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
                Start Free, Scale When You&apos;re Ready
              </h2>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {PRICING_TIERS.map((tier) => (
                <div
                  key={tier.name}
                  className={`flex flex-col justify-between rounded-2xl border p-6 ${
                    tier.highlighted
                      ? "border-violet-500/60 bg-gradient-to-b from-violet-950/50 to-[#0e1022] shadow-[0_0_45px_rgba(124,58,237,0.22)]"
                      : "border-white/10 bg-[#0d0f20]/80"
                  }`}
                >
                  <div>
                    <h3 className="text-lg font-semibold text-white">{tier.name}</h3>
                    <p className="mt-1 text-xs text-slate-400">{tier.subtitle}</p>
                    <div className="mt-4 flex items-baseline gap-1">
                      <span className="text-3xl font-extrabold text-white">{tier.price}</span>
                      <span className="text-xs text-slate-400">{tier.period}</span>
                    </div>
                    <ul className="mt-5 space-y-2.5 text-sm text-slate-300">
                      {tier.items.map((pt) => (
                        <li key={pt} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    to="/register"
                    className={`mt-6 inline-flex w-full items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                      tier.highlighted
                        ? "bg-violet-600 text-white hover:bg-violet-500"
                        : "border border-white/15 bg-white/5 text-white hover:bg-white/10"
                    }`}
                  >
                    {tier.cta}
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* About & Footer CTA */}
        <section id="about" className="border-t border-white/5 py-14">
          <div className="mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8">
            <h2 className="text-2xl font-bold text-white sm:text-3xl">
              Built for Deep Work, Relationships, and Calm Focus
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-base">
              Chronos AI combines MongoDB-backed persistence, Gemini tool-calling orchestration, and
              automated SMTP briefings so your deadlines, habits, and loved ones&apos; milestones live
              in one dependable workspace.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-600/30 hover:brightness-110"
              >
                Create Free Account <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="rounded-xl border border-white/15 bg-white/5 px-6 py-3 text-sm font-semibold text-slate-200 hover:bg-white/10"
              >
                Sign In to Workspace
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/10 bg-[#05060f] py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <ChronosOrb className="h-4 w-4" />
            <span className="font-semibold text-slate-300">Chronos AI</span>
            <span>· Autonomous Personal Schedule &amp; Life Management</span>
          </div>
          <span>© 2026 Chronos AI. All rights reserved.</span>
        </div>
      </footer>

      {/* Interactive Demo Modal */}
      {demoModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg rounded-2xl border border-violet-500/35 bg-[#0e1022] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="demo-modal-title" className="text-lg font-bold text-white">
                  Explore Chronos AI Live
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  Launch the interactive Demo Workspace with sample tasks, schedules, birthdays, and
                  AI chat commands ready to test.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDemoModalOpen(false)}
                aria-label="Close demo dialog"
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {demoError && (
              <div className="mt-4 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                {demoError}
              </div>
            )}

            <div className="mt-5 space-y-2.5 rounded-xl border border-white/10 bg-[#14172e] p-4 text-xs text-slate-300">
              <p className="font-semibold text-white">Try asking Chronos AI once inside:</p>
              <p className="rounded-lg bg-white/5 px-3 py-2 font-mono text-[11px] text-sky-300">
                &quot;Plan my tasks for tomorrow and add a team meeting at 2 PM.&quot;
              </p>
              <p className="rounded-lg bg-white/5 px-3 py-2 font-mono text-[11px] text-violet-300">
                &quot;Remind me about Mother&apos;s Birthday on Dec 10 and send a test briefing.&quot;
              </p>
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDemoModalOpen(false)}
                className="cursor-pointer rounded-xl border border-white/15 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={demoLoading}
                onClick={() => void handleLaunchDemo()}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-4 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60"
              >
                {demoLoading ? "Launching..." : "Launch Demo Workspace"}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
