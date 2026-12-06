import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { ChatMarkdown } from "@/components/ChatMarkdown";
import { AuthProvider } from "@/contexts/AuthContext";
import { AppShell } from "@/layouts/AppShell";
import { AnalyticsPage } from "@/pages/AnalyticsPage";
import { AssistantPage } from "@/pages/AssistantPage";
import { CalendarPage } from "@/pages/CalendarPage";
import { OverviewPage } from "@/pages/OverviewPage";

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
});
