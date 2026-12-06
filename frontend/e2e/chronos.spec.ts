import { expect, test } from "@playwright/test";

test.describe("Chronos AI End-to-End Flow (Mock Mode)", () => {
  test("login, tasks, special dates, assistant, schedule, email preview, settings, calendar", async ({
    page,
  }) => {
    await page.goto("/");

    // 1. Landing page -> Log In -> Demo Workspace + dismiss first-comer User Manual
    await page.getByRole("link", { name: "Log In" }).click();
    await page.getByRole("button", { name: /Demo Workspace/i }).click();
    const skipTour = page.getByRole("button", { name: /Skip Tour/i });
    await skipTour.waitFor({ state: "visible", timeout: 10000 }).catch(() => undefined);
    if (await skipTour.isVisible()) {
      await skipTour.click();
    }
    await expect(page.getByText(/Next Daily Briefing/i)).toBeVisible();

    // 2. Task creation
    await page.getByRole("link", { name: "Tasks" }).click();
    await page.getByRole("button", { name: /New Task/i }).click();
    await page.locator("form input").first().fill("E2E Chronos Verification Task");
    await page.getByRole("button", { name: /Create Task/i }).click();
    await expect(page.getByText("E2E Chronos Verification Task")).toBeVisible();

    // 3. Special event creation
    await page.getByRole("link", { name: "Special Dates" }).click();
    await page.getByRole("button", { name: /Add Special Date/i }).click();
    await page.getByPlaceholder("Mother's Birthday").fill("E2E Anniversary");
    await page.getByPlaceholder("03-12 or 1972-03-12").fill("12-18");
    await page.getByRole("button", { name: /^Next$/i }).click();
    await page.getByRole("button", { name: /^Next$/i }).click();
    await page.getByRole("button", { name: /Save Special Date/i }).click();
    await expect(page.getByText("E2E Anniversary")).toBeVisible();

    // 4. AI assistant interaction
    await page.getByRole("link", { name: "AI Assistant" }).click();
    await page.getByPlaceholder(/Type a message/i).fill("What birthdays are coming up this month?");
    await page.getByRole("button", { name: /Send/i }).click();
    await expect(page.getByText(/Upcoming special dates|E2E Anniversary/i).first()).toBeVisible();

    // 5. Daily schedule generation
    await page.getByRole("link", { name: "My Schedule" }).click();
    await page.getByRole("button", { name: /Regenerate Plan/i }).click();
    await expect(page.getByText(/Timeline for/i)).toBeVisible();

    // 6. Email preview & test briefing
    await page.getByRole("link", { name: "Email History" }).click();
    await page.getByRole("button", { name: /Send Test Briefing/i }).click();
    await expect(page.getByText(/mock_sent/i)).toBeVisible();

    // 7. Notification settings
    await page.getByRole("link", { name: "Settings" }).click();
    await page.getByRole("button", { name: /Save Preferences/i }).click();
    await expect(page.getByText(/Saved successfully/i)).toBeVisible();

    // 8. Calendar synchronization
    await page.getByRole("link", { name: "Calendar" }).click();
    await page.getByRole("button", { name: /Sync Google Calendar/i }).click();
  });
});
