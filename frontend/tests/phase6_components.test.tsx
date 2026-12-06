import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { ChatMarkdown } from "@/components/ChatMarkdown";
import { AuthProvider } from "@/contexts/AuthContext";
import { AppShell } from "@/layouts/AppShell";
import { AdminAnalyticsPage } from "@/pages/AdminAnalyticsPage";
import { AdminUsersPage } from "@/pages/AdminUsersPage";
import { AnalyticsPage } from "@/pages/AnalyticsPage";
import { AssistantPage } from "@/pages/AssistantPage";
import { CalendarPage } from "@/pages/CalendarPage";
import { ContactsPage } from "@/pages/ContactsPage";
import { EmailHistoryPage } from "@/pages/EmailHistoryPage";
import { GoalsPage } from "@/pages/GoalsPage";
import { MemoryPage } from "@/pages/MemoryPage";
import { OverviewPage } from "@/pages/OverviewPage";
import { RemindersPage } from "@/pages/RemindersPage";
import { SchedulePage } from "@/pages/SchedulePage";
import { SettingsPage } from "@/pages/SettingsPage";
import { SpecialDatesPage } from "@/pages/SpecialDatesPage";

describe("Chronos AI Authenticated Components", () => {
  it("renders Overview KPIs, priority tasks, and upcoming special dates", async () => {
    localStorage.setItem("chronos_access_token", "mock-jwt");

    const fetchMock = vi.fn().mockImplementation((input: string) => {
      if (input.includes("/settings")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            user: { id: "u1", full_name: "Alex Mercer", email: "alex@example.com", timezone: "Asia/Colombo", is_active: true, created_at: "2026-12-01T00:00:00Z" },
            preferences: { daily_email_time: "06:00", theme: "dark" },
          }),
        });
      }
      if (input.includes("/tasks")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => [
            {
              id: "t1",
              user_id: "u1",
              title: "Complete AI Capstone",
              priority: "Critical",
              priority_score: 95,
              status: "Pending",
              estimated_duration_minutes: 60,
              postponed_count: 0,
              created_at: "2026-12-01T00:00:00Z",
              updated_at: "2026-12-01T00:00:00Z",
              subtasks: [],
              depends_on_task_ids: [],
            },
          ],
        });
      }
      if (input.includes("/special-events")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => [
            {
              id: "s1",
              user_id: "u1",
              title: "Mother's Birthday",
              event_type: "birthday",
              event_date: "03-12",
              recurrence_rule: "yearly",
              reminder_days: [7, 1, 0],
              leap_day_policy: "feb28",
              notification_enabled: true,
              next_occurrence: "2027-03-12",
              days_remaining: 14,
            },
          ],
        });
      }
      if (input.includes("/calendar/events")) {
        return Promise.resolve({ ok: true, status: 200, json: async () => [] });
      }
      if (input.includes("/plans/today")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            id: "p1",
            plan_date: "2026-12-06",
            generated_schedule: [],
            unscheduled_tasks: [],
            ai_recommendations: [],
            total_planned_minutes: 0,
            status: "draft",
          }),
        });
      }
      return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
    });

    vi.stubGlobal("fetch", fetchMock);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AuthProvider>
            <OverviewPage />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("Complete AI Capstone")).toBeInTheDocument();
    expect(await screen.findByText("Mother's Birthday")).toBeInTheDocument();
    expect(screen.getByText(/Next Daily Briefing/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open Calendar/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Skip Complete AI Capstone" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/tasks/t1"),
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ status: "Cancelled" }),
        })
      )
    );

    const completeBtn = await screen.findByRole("button", { name: "Complete Complete AI Capstone" });
    await waitFor(() => expect(completeBtn).not.toBeDisabled());
    fireEvent.click(completeBtn);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/tasks/t1/complete"),
        expect.objectContaining({ method: "POST" })
      )
    );
  });

  it("renders chat markdown bold and italic without literal asterisks", () => {
    const { container } = render(
      <ChatMarkdown content={"Completed **2 action(s)**:\n- Added **ML Assignment** and *Review Notes*"} />
    );
    expect(container.textContent).not.toContain("**");
    expect(container.querySelector("strong")?.textContent).toBe("2 action(s)");
    expect(container.querySelector("em")?.textContent).toBe("Review Notes");
  });

  it("shows first-comer User Manual after login, steps through chapters, and remembers dismissal", async () => {
    localStorage.clear();
    localStorage.setItem("chronos_access_token", "mock-jwt");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          user: {
            id: "u-first",
            full_name: "Dasun Perera",
            email: "dasun@example.com",
            timezone: "Asia/Colombo",
            is_active: true,
            created_at: "2026-12-01T00:00:00Z",
          },
          preferences: { daily_email_time: "06:00", theme: "dark" },
        }),
      })
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AuthProvider>
            <AppShell />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("Chronos AI User Manual")).toBeInTheDocument();
    expect(screen.getByText(/Welcome, Dasun!/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Next$/i }));
    expect(screen.getByRole("heading", { name: "Command Everything via AI Assistant" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Skip Tour/i }));
    expect(screen.queryByText("Chronos AI User Manual")).not.toBeInTheDocument();
    expect(localStorage.getItem("chronos_user_manual_seen_u-first")).toBe("true");

    fireEvent.click(screen.getAllByRole("button", { name: "Open User Manual" })[0]);
    expect(screen.getByText("Chronos AI User Manual")).toBeInTheDocument();
  });

  it("renders redesigned CalendarPage with Week view, Mini Calendar, and Upcoming Events", async () => {
    localStorage.setItem("chronos_access_token", "mock-jwt");
    const todayIso = new Date().toISOString().slice(0, 10);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: string) => {
        if (input.includes("/calendar/events")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => [
              {
                id: "ev-1",
                user_id: "u1",
                title: "Project Meeting",
                start_time: `${todayIso}T10:00:00`,
                end_time: `${todayIso}T11:00:00`,
                all_day: false,
                source: "chronos",
                sync_status: "synced",
                category: "Work",
              },
              {
                id: "ev-2",
                user_id: "u1",
                title: "Design Sync",
                start_time: `${todayIso}T10:30:00`,
                end_time: `${todayIso}T11:30:00`,
                all_day: false,
                source: "chronos",
                sync_status: "synced",
                category: "Education",
              },
            ],
          });
        }
        if (input.includes("/special-events")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => [
              {
                id: "sp-1",
                user_id: "u1",
                title: "Mom's Birthday",
                event_type: "birthday",
                event_date: todayIso.slice(5),
                recurrence_rule: "yearly",
                reminder_days: [7, 1, 0],
                leap_day_policy: "feb28",
                notification_enabled: true,
                next_occurrence: todayIso,
                days_remaining: 0,
              },
            ],
          });
        }
        if (input.includes("/plans/today")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => ({
              id: "plan-1",
              plan_date: todayIso,
              generated_schedule: [],
              unscheduled_tasks: [],
              ai_recommendations: [],
              total_planned_minutes: 0,
              status: "draft",
            }),
          });
        }
        return Promise.resolve({ ok: true, status: 200, json: async () => [] });
      })
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <CalendarPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("Manage your events, schedule and important dates")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sync Google Calendar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /New Event/i })).toBeInTheDocument();
    expect(screen.getByText("Upcoming Events")).toBeInTheDocument();
    expect((await screen.findAllByText("Project Meeting")).length).toBeGreaterThan(0);
    expect((await screen.findAllByText("Design Sync")).length).toBeGreaterThan(0);
    expect((await screen.findAllByText("Mom's Birthday")).length).toBeGreaterThan(0);

    // Overlapping timed events should split horizontally (50% lane width)
    const projectBtn = screen
      .getAllByRole("button")
      .find((b) => b.textContent?.includes("Project Meeting") && b.style.width);
    const designBtn = screen
      .getAllByRole("button")
      .find((b) => b.textContent?.includes("Design Sync") && b.style.width);
    expect(projectBtn?.style.width).toBe("calc(50% - 6px)");
    expect(designBtn?.style.width).toBe("calc(50% - 6px)");

    fireEvent.click(screen.getByRole("button", { name: "Agenda" }));
    expect(screen.getAllByText(/All day/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/3 scheduled items/i)).toBeInTheDocument();
  });

  it("renders redesigned AnalyticsPage with KPIs, charts, Weekly Activity, Goals Progress, and AI Insights", async () => {
    localStorage.setItem("chronos_access_token", "mock-jwt");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: string) => {
        if (input.includes("/analytics/productivity")) {
          const sample = {
            period_days: 7,
            total_tasks: 12,
            completed_count: 9,
            pending_count: 3,
            overdue_count: 2,
            completion_rate: 75,
            planned_minutes: 1860,
            actual_minutes: 1710,
            category_breakdown: [
              { category: "Study / Learning", total: 5, completed: 4, minutes: 650 },
              { category: "Project / Work", total: 4, completed: 3, minutes: 410 },
            ],
            insights: ["Great progress! Your task completion rate is up 25% compared to last week."],
          };
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => ({ daily: sample, weekly: sample, monthly: { ...sample, completion_rate: 82 } }),
          });
        }
        if (input.includes("/goals")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => [
              { id: "g1", title: "Complete AI Certificate", progress: 65, status: "active" },
            ],
          });
        }
        if (input.includes("/plans/today")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => ({ generated_schedule: [] }),
          });
        }
        return Promise.resolve({ ok: true, status: 200, json: async () => [] });
      })
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AnalyticsPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("75%")).toBeInTheDocument();
    expect(screen.getByText("Task Completion Trend")).toBeInTheDocument();
    expect(screen.getByText("Time Allocation by Category")).toBeInTheDocument();
    expect(screen.getByText("Weekly Activity")).toBeInTheDocument();
    expect(screen.getByText("Goals Progress")).toBeInTheDocument();
    expect(screen.getByText("Complete AI Certificate")).toBeInTheDocument();
    expect(screen.getByText("AI Productivity Insights")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "30D" }));
    expect(await screen.findByText("82%")).toBeInTheDocument();
  });

  it("renders redesigned AssistantPage with companion bot banner, Quick Actions, Suggested Prompts, and Schedule preview", async () => {
    localStorage.setItem("chronos_access_token", "mock-jwt");

    const fetchSpy = vi.fn().mockImplementation((input: string) => {
        if (input.includes("/assistant/chat")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => ({
              conversation_id: "conv-1",
              message: {
                id: "m3",
                conversation_id: "conv-1",
                role: "assistant",
                content: "Scheduled!",
                created_at: "2026-12-06T20:44:00Z",
              },
            }),
          });
        }
        if (input.includes("/assistant/conversations")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => [
              {
                id: "conv-1",
                title: "Tomorrow plan",
                created_at: "2026-12-06T20:42:00Z",
                updated_at: "2026-12-06T20:43:00Z",
                messages: [
                  {
                    id: "m1",
                    conversation_id: "conv-1",
                    role: "user",
                    content: "Plan my tasks for tomorrow and add them to my schedule.",
                    created_at: "2026-12-06T20:42:00Z",
                  },
                  {
                    id: "m2",
                    conversation_id: "conv-1",
                    role: "assistant",
                    content: "I've created an optimized plan for **tomorrow**:",
                    created_at: "2026-12-06T20:43:00Z",
                    structured_cards: [
                      {
                        type: "schedule",
                        data: {
                          plan_date: "Monday, December 7, 2026",
                          generated_schedule: [
                            {
                              title: "Morning routine",
                              start_time: "2026-12-07T06:00:00Z",
                              duration_minutes: 30,
                            },
                            {
                              title: "Machine Learning studies",
                              start_time: "2026-12-07T08:00:00Z",
                              duration_minutes: 120,
                            },
                          ],
                        },
                      },
                    ],
                  },
                ],
              },
            ],
          });
        }
        return Promise.resolve({ ok: true, status: 200, json: async () => [] });
      });
    vi.stubGlobal("fetch", fetchSpy);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AuthProvider>
            <AssistantPage />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("Morning routine")).toBeInTheDocument();
    expect(screen.getByText("Machine Learning studies")).toBeInTheDocument();
    expect(screen.getByText("2 activities")).toBeInTheDocument();
    expect(screen.getByAltText("Chronos AI Assistant Companion")).toBeInTheDocument();
    expect(screen.getByText("Online")).toBeInTheDocument();
    expect(screen.getByText("Quick Actions")).toBeInTheDocument();
    expect(screen.getByText("Suggested Prompts")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /View in Calendar/i })).toBeInTheDocument();

    const composer = screen.getByPlaceholderText(/Type a message/i) as HTMLTextAreaElement;
    expect(composer.tagName).toBe("TEXTAREA");
    fireEvent.change(composer, { target: { value: "**Daily Plan**\n- 6:00 AM Morning routine\n- 8:00 AM Study" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() =>
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringContaining("/assistant/chat"),
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({
            message: "**Daily Plan**\n- 6:00 AM Morning routine\n- 8:00 AM Study",
            conversation_id: "conv-1",
          }),
        })
      )
    );
  });

  it("renders redesigned SchedulePage with 3-column cockpit, KPIs, Timeline, Task Summary, and Insights", async () => {
    localStorage.setItem("chronos_access_token", "mock-jwt");
    const todayIso = new Date().toISOString().slice(0, 10);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: string) => {
        if (input.includes("/plans/today")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => ({
              id: "plan-1",
              plan_date: todayIso,
              generated_schedule: [
                {
                  block_type: "calendar_event",
                  title: "Morning Routine",
                  start_time: `${todayIso}T06:30:00Z`,
                  end_time: `${todayIso}T07:00:00Z`,
                  duration_minutes: 30,
                  category: "Personal",
                  reason: "Wake up, stretch, plan the day",
                },
                {
                  block_type: "task",
                  title: "Machine Learning Studies",
                  start_time: `${todayIso}T08:00:00Z`,
                  end_time: `${todayIso}T10:00:00Z`,
                  duration_minutes: 120,
                  priority: "High",
                  category: "Education",
                  reason: "Model tuning & evaluation",
                },
              ],
              unscheduled_tasks: [],
              ai_recommendations: ["High-priority deep work scheduled earlier."],
              total_planned_minutes: 150,
              status: "draft",
            }),
          });
        }
        if (input.includes("/goals")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => [{ id: "g1", title: "Complete ML assignment", progress: 70, status: "active" }],
          });
        }
        if (input.includes("/tasks")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => [
              { id: "t1", title: "ML Prep", status: "Completed", created_at: `${todayIso}T00:00:00Z` },
              { id: "t2", title: "CV Lab", status: "In Progress", created_at: `${todayIso}T00:00:00Z` },
            ],
          });
        }
        return Promise.resolve({ ok: true, status: 200, json: async () => [] });
      })
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AuthProvider>
            <SchedulePage />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText(`Timeline for ${todayIso}`)).toBeInTheDocument();
    expect(screen.getByText("Morning Routine")).toBeInTheDocument();
    expect(screen.getByText("Machine Learning Studies")).toBeInTheDocument();
    expect(screen.getByText("Total Scheduled")).toBeInTheDocument();
    expect(screen.getByText("Focused Work")).toBeInTheDocument();
    expect(screen.getByText("AI Scheduling Insights")).toBeInTheDocument();
    expect(screen.getByText("Task Summary")).toBeInTheDocument();
    expect(screen.getByText("Complete ML assignment")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Approve Schedule/i })).toBeInTheDocument();
  });

  it("renders redesigned SpecialDatesPage with KPIs, Upcoming list, Calendar, Automatic Reminders, and Month Donut", async () => {
    localStorage.setItem("chronos_access_token", "mock-jwt");
    const todayIso = new Date().toISOString().slice(0, 10);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: string) => {
        if (input.includes("/special-events")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => [
              {
                id: "sd-1",
                user_id: "u1",
                title: "Sister's birthday",
                event_type: "birthday",
                event_date: todayIso.slice(5),
                recurrence_rule: "yearly",
                reminder_days: [7, 3, 1, 0],
                leap_day_policy: "feb28",
                notification_enabled: true,
                next_occurrence: todayIso,
                days_remaining: 16,
              },
              {
                id: "sd-2",
                user_id: "u1",
                title: "Grandparents' anniversary",
                event_type: "wedding_anniversary",
                event_date: todayIso.slice(5),
                recurrence_rule: "yearly",
                reminder_days: [7, 3, 1, 0],
                leap_day_policy: "feb28",
                notification_enabled: true,
                next_occurrence: todayIso,
                days_remaining: 23,
              },
            ],
          });
        }
        return Promise.resolve({ ok: true, status: 200, json: async () => [] });
      })
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <SpecialDatesPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("Sister's birthday")).toBeInTheDocument();
    expect(screen.getByText("Grandparents' anniversary")).toBeInTheDocument();
    expect(screen.getByText("Total Special Dates")).toBeInTheDocument();
    expect(screen.getByText("Upcoming Special Dates")).toBeInTheDocument();
    expect(screen.getByText("Automatic Reminders")).toBeInTheDocument();
    expect(screen.getByText("This Month at a Glance")).toBeInTheDocument();
    expect(screen.getByText("16 days left")).toBeInTheDocument();

    // Open Create Special Date 3-step form wizard
    fireEvent.click(screen.getByRole("button", { name: /Add Special Date/i }));
    expect(screen.getByText("Create Special Date")).toBeInTheDocument();
    expect(screen.getByText("Details")).toBeInTheDocument();
    expect(screen.getByText("Reminders")).toBeInTheDocument();
    expect(screen.getByText("Review")).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Mother's Birthday"), {
      target: { value: "Mom's Celebration" },
    });
    fireEvent.change(screen.getByPlaceholderText("03-12 or 1972-03-12"), {
      target: { value: "12-10" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Next$/i }));
    expect(screen.getByPlaceholderText("e.g., Amma")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Next$/i }));
    expect(screen.getByText("Mom's Celebration")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Save Special Date/i }));
  });

  it("renders redesigned SettingsPage with tabs, Bento sections, switches, and saves preferences", async () => {
    localStorage.setItem("chronos_access_token", "mock-jwt");

    const fetchMock = vi.fn().mockImplementation((input: string, init?: RequestInit) => {
      if (input.includes("/settings") && init?.method === "PATCH") {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ status: "ok" }),
        });
      }
      if (input.includes("/settings")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            user: {
              id: "u1",
              full_name: "Alex Mercer",
              email: "alex@example.com",
              timezone: "Asia/Colombo",
              is_active: true,
              created_at: "2026-12-01T00:00:00Z",
            },
            preferences: {
              working_hours_start: "09:00",
              working_hours_end: "18:00",
              sleep_time: "22:30",
              daily_email_time: "06:00",
              daily_email_enabled: true,
              evening_email_enabled: false,
              weekly_report_enabled: true,
              theme: "dark",
            },
          }),
        });
      }
      if (input.includes("/integrations")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => [],
        });
      }
      return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
    });

    vi.stubGlobal("fetch", fetchMock);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AuthProvider>
            <SettingsPage />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByDisplayValue("Alex Mercer")).toBeInTheDocument();
    expect(screen.getByText("Profile & Schedule Preferences")).toBeInTheDocument();
    expect(screen.getByText("Email Notifications")).toBeInTheDocument();
    expect(screen.getByText("Google Integration (Calendar & Gmail)")).toBeInTheDocument();
    expect(screen.getByText("Data Management")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect Google" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Export My Data/i })).toBeInTheDocument();

    // Toggle evening summary switch & save preferences
    const eveningSwitch = screen.getByRole("switch", { name: /Enable Evening Summary Email/i });
    fireEvent.click(eveningSwitch);
    expect(eveningSwitch).toHaveAttribute("aria-checked", "true");

    fireEvent.click(screen.getByRole("button", { name: /Save Preferences/i }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => String(url).includes("/settings") && (init as RequestInit)?.method === "PATCH"
        )
      ).toBe(true);
    });

    // Switch to Appearance tab cleanly
    fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
    expect(screen.getByText("Cosmic Violet")).toBeInTheDocument();
  });

  it("isolates admin navigation in AppShell and renders AdminUsersPage & AdminAnalyticsPage", async () => {
    localStorage.setItem("chronos_access_token", "mock-admin-jwt");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: string) => {
        if (input.includes("/settings")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => ({
              user: {
                id: "admin-1",
                full_name: "Chronos Admin",
                email: "admin@chronos.ai",
                timezone: "Asia/Colombo",
                role: "admin",
                is_active: true,
                created_at: "2026-12-01T00:00:00Z",
              },
              preferences: { theme: "dark" },
            }),
          });
        }
        if (input.includes("/admin/users")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => [
              {
                id: "u1",
                full_name: "Alex Mercer",
                email: "alex@example.com",
                timezone: "Asia/Colombo",
                role: "user",
                is_active: true,
                created_at: "2026-12-01T00:00:00Z",
                tasks_count: 8,
                completed_tasks_count: 6,
                goals_count: 2,
                special_events_count: 3,
                memories_count: 4,
              },
            ],
          });
        }
        if (input.includes("/admin/analytics")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => ({
              total_users: 5,
              active_users: 4,
              inactive_users: 1,
              admin_users: 1,
              total_tasks: 20,
              completed_tasks: 14,
              pending_tasks: 5,
              overdue_tasks: 1,
              task_completion_rate: 70,
              total_goals: 6,
              completed_goals: 2,
              total_special_events: 8,
              total_reminders: 10,
              total_emails_sent: 12,
              total_memories: 15,
              connected_google_accounts: 2,
              tasks_by_status: [{ domain: "Completed", count: 14 }],
              activity_by_domain: [{ domain: "Tasks", count: 20 }],
              top_users: [
                {
                  id: "u1",
                  full_name: "Alex Mercer",
                  email: "alex@example.com",
                  role: "user",
                  tasks_count: 8,
                  completed_tasks_count: 6,
                  completion_rate: 75,
                },
              ],
            }),
          });
        }
        return Promise.resolve({ ok: true, status: 200, json: async () => [] });
      })
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AuthProvider>
            <AppShell />
            <AdminUsersPage />
            <AdminAnalyticsPage />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("Registered Accounts")).toBeInTheDocument();
    expect(await screen.findByText("Most Active Users")).toBeInTheDocument();

    // Expand sidebar rail to verify Admin-only navigation links
    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(screen.getByText("Admin Portal")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "User Management" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Platform Analytics" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Overview" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Special Dates" })).not.toBeInTheDocument();
  });

  it("renders upgraded ContactsPage, RemindersPage, GoalsPage, EmailHistoryPage, and MemoryPage", async () => {
    localStorage.setItem("chronos_access_token", "mock-jwt");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: string) => {
        if (input.includes("/contacts")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => [
              { id: "c1", name: "Nimali Perera", relationship: "Mother", birthday: "12-10", interests: "Gardening" },
            ],
          });
        }
        if (input.includes("/reminders")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => [
              { id: "r1", title: "Call Mom", reminder_time: "2026-12-10T09:00:00Z", notification_channel: "email", status: "pending" },
            ],
          });
        }
        if (input.includes("/notifications")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => [
              { id: "n1", title: "Morning Plan", message: "2 tasks today", priority: "normal", is_read: false, created_at: "2026-12-06T06:00:00Z" },
            ],
          });
        }
        if (input.includes("/goals")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => [
              { id: "g1", title: "Finish ML Research", description: "Complete draft", target_date: "2026-12-30", progress: 60, status: "active" },
            ],
          });
        }
        if (input.includes("/emails/history")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => [
              { id: "e1", subject: "Daily Chronos Briefing", recipient: "alex@example.com", email_type: "daily_briefing", delivery_status: "mock_sent", created_at: "2026-12-06T06:00:00Z" },
            ],
          });
        }
        if (input.includes("/memories")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => [
              { id: "m1", memory_type: "preference", memory_key: "deep_work", memory_value: "Prefers mornings", source: "manual", confidence: 0.95 },
            ],
          });
        }
        return Promise.resolve({ ok: true, status: 200, json: async () => [] });
      })
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <ContactsPage />
          <RemindersPage />
          <GoalsPage />
          <EmailHistoryPage />
          <MemoryPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("Nimali Perera")).toBeInTheDocument();
    expect(await screen.findByText("Call Mom")).toBeInTheDocument();
    expect(await screen.findByText("Finish ML Research")).toBeInTheDocument();
    expect(await screen.findByText("Daily Chronos Briefing")).toBeInTheDocument();
    expect(await screen.findByText("deep_work")).toBeInTheDocument();
    expect(screen.getByText("mock_sent")).toBeInTheDocument();
    expect(screen.getAllByText("95%").length).toBeGreaterThanOrEqual(2);
  });
});
