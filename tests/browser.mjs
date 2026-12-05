import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const base = process.env.TEST_URL || "http://127.0.0.1:5173";
const mac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_PATH || (existsSync(mac) ? mac : undefined),
  channel: process.env.CHROME_PATH || existsSync(mac) ? undefined : "chrome",
});
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 950 },
  timezoneId: "Asia/Kolkata",
  reducedMotion: "reduce",
});
const p = await ctx.newPage(),
  errors = [];
p.setDefaultTimeout(15000);
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});

const goto = async (path) => {
  await p.goto(base + path);
  await p.locator("h1:visible,h2:visible").first().waitFor();
  await p.locator(".skeleton").waitFor({ state: "hidden" });
};
const btn = (name) => p.getByRole("button", { name, exact: true });
const heading = (name) =>
  p.getByRole("heading", { name, exact: true }).waitFor();
const click = (name) => btn(name).click();
const label = (name) => p.getByLabel(name, { exact: true });
const screenshot = async (name) => {
  if (process.env.SCREENSHOTS) {
    mkdirSync(process.env.SCREENSHOTS, { recursive: true });
    await p.screenshot({
      path: join(process.env.SCREENSHOTS, name + ".png"),
      animations: "disabled",
    });
  }
};
async function overflow(path, width) {
  const delta = await p.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  assert.ok(delta <= 1, path + " at " + width + " overflows by " + delta);
}

try {
  // Root & Protected route checks
  await goto("/");
  await heading("Welcome back");
  assert.match(p.url(), /\/teacher\/login$/);

  await goto("/teacher/profile");
  await heading("Welcome back");
  assert.match(p.url(), /\/teacher\/login$/);
  await screenshot("login");
  await click("Forgot password?");
  await heading("Password recovery");
  await p.keyboard.press("Escape");
  await label("Email or employee ID").fill("MTA-014");
  await p.getByPlaceholder("Enter your password").fill("incorrect");
  await click("Show password");
  assert.equal(
    await p.getByPlaceholder("Enter your password").getAttribute("type"),
    "text",
  );
  await click("Sign in");
  await p.getByRole("alert").waitFor();
  await p.getByPlaceholder("Enter your password").fill("TeacherDemo1");
  await click("Sign in");
  await heading("My profile");
  assert.match(p.url(), /\/teacher\/profile$/);

  await goto("/");
  await heading("Dashboard overview");
  assert.match(p.url(), /\/teacher\/dashboard$/);
  await screenshot("dashboard");

  // Legacy redirects
  await goto("/dashboard");
  await heading("Dashboard overview");
  assert.match(p.url(), /\/teacher\/dashboard$/);
  await goto("/homework/new");
  await heading("Create homework");
  assert.match(p.url(), /\/teacher\/homework\/create$/);

  // Sidebar collapse & theme persistence (Light / Dark / System)
  await goto("/teacher/dashboard");
  await click("Collapse sidebar");
  await click("Expand sidebar");
  await click("Switch to dark mode");
  await p.reload();
  await heading("Dashboard overview");
  assert.equal(await p.locator("html").getAttribute("data-theme"), "dark");
  await screenshot("dark");
  await click("Switch to light mode");

  // Search workspace
  await click("Search workspace");
  await p
    .getByPlaceholder("Search pages, classes, students or homework")
    .fill("Aanya");
  await p.locator(".search-results button").first().click();
  await heading("Student profile");
  await p.keyboard.press("Escape");

  // Phase 1: Classes & Attendance
  await goto("/teacher/classes");
  await click("List view");
  await label("Filter subject").selectOption("physics");
  assert.equal(await p.locator(".class-card").count(), 2);
  await p.getByPlaceholder("Search classes").fill("unknown");
  await headingOrText("No results");

  await goto("/teacher/attendance?class=class-5");
  assert.ok(await btn("Submit attendance").isDisabled());
  await click("Mark all present");
  await p
    .locator(".register-row")
    .first()
    .getByRole("button", { name: "Absent", exact: true })
    .click();
  await click("Save draft");
  await headingOrText("Attendance draft saved");
  await p.reload();
  await heading("Class register");
  assert.equal(await p.locator("button.absent[aria-pressed=true]").count(), 1);
  await click("Mark all present");
  await click("Submit attendance");
  await click("Confirm submission");
  await headingOrText("Submitted register · read-only");
  await click("Attendance history");
  assert.match(p.url(), /\/teacher\/attendance\/history$/);
  await btn("Open register").first().click();
  await heading("Class register");

  // Phase 1: Homework
  await goto("/teacher/homework/create");
  await label("Assignment title").fill("Browser-test geometry");
  await label("Description").fill("Review two examples.");
  await label("Instructions").fill("Show your working.");
  await click("Save draft");
  await heading("Homework & assignments");
  await p
    .getByRole("link", { name: "Browser-test geometry", exact: true })
    .click();
  await click("Publish");
  await headingOrText("Homework published");

  // Phase 2 Module 1: Syllabus Tracking
  await goto("/teacher/syllabus");
  await heading("Syllabus tracking");
  await p.getByRole("tab", { name: "Progress analytics" }).click();
  await headingOrText("Planned vs actual syllabus progress");
  await p.getByRole("tab", { name: "Assigned syllabi" }).click();
  await p.getByRole("link", { name: "View details" }).first().click();
  await btn("Progress history").click();
  await heading("Syllabus progress history");
  await p.keyboard.press("Escape");
  await p
    .locator(".topic-status-toggle")
    .first()
    .getByRole("button", { name: "Completed" })
    .click();
  await headingOrText('Topic marked "Completed"');

  // Phase 2 Module 3: Examinations & Marks Entry
  await goto("/teacher/examinations/exam-hy-c0/marks");
  await heading("Marks entry · Half-Yearly Examination — Mathematics");
  const firstTheory = p
    .locator(".marks-table tbody tr")
    .first()
    .locator("input.mark-cell-input")
    .first();
  await firstTheory.fill("999");
  await headingOrText("Fix highlighted invalid marks before submitting");
  await firstTheory.fill("72");
  await click("Save draft");
  await headingOrText("Marks draft saved");
  await click("Student card");
  await btn("Next").click();
  await btn("Previous").click();
  await click("Table");

  // Phase 2 Module 4: Student Performance Analytics
  await goto("/teacher/performance");
  await heading("Student performance analytics");
  await p.getByRole("link", { name: "View details" }).first().click();
  await label("Observation / academic remark").fill("Steady analytical growth.");
  await click("Save remark");
  await headingOrText("Support note saved");

  // Phase 2 Module 5: Academic Calendar
  await goto("/teacher/calendar");
  await heading("Academic calendar");
  await click("Add reminder");
  await label("Title").fill("Verify Science Models");
  await click("Save reminder");
  await headingOrText("Reminder saved");

  // Phase 2 Module 6: Notices & Notifications
  await goto("/teacher/notices/notice-1");
  await click("Acknowledge notice");
  await headingOrText("Notice acknowledgement recorded");
  await goto("/teacher/notifications");
  await heading("Notification centre");

  // Phase 3 Module 1: My Tasks & Responsibilities
  await goto("/teacher/tasks");
  await heading("My tasks & responsibilities");
  await screenshot("tasks");
  await p.getByRole("tab", { name: "Kanban board" }).click();
  await p.getByRole("tab", { name: "List view" }).click();
  await goto("/teacher/tasks/task-1");
  await click("Start task");
  await headingOrText("Task started");
  await label("Completion notes (required to submit)").fill(
    "Compiled all 30 PTM student folders.",
  );
  await click("Submit for review");
  await headingOrText("Task work submitted for review");
  await goto("/teacher/tasks/create");
  await heading("Create custom task");
  await label("Task title").fill("Prepare Geometry Kit Checklist");
  await label("Description & notes").fill("Check compasses and protractors.");
  await click("Save custom task");
  await headingOrText("Custom task created");
  await p
    .getByRole("link", { name: "Prepare Geometry Kit Checklist", exact: true })
    .click();
  await click("Mark completed");
  await headingOrText("Custom task marked completed");

  // Phase 3 Module 2: Staff Attendance
  await goto("/teacher/my-attendance");
  await heading("My staff attendance");
  await screenshot("staff-attendance");
  const isSunday = new Date().getDay() === 0;
  if (!isSunday) {
    await click("Check in");
    await headingOrText("Demo check-in recorded");
    await click("Check out");
    await headingOrText("Demo check-out recorded");
  }
  await goto("/teacher/my-attendance/history");
  await heading("Monthly staff attendance log");
  await goto("/teacher/my-attendance/corrections");
  await heading("Attendance correction requests");

  // Phase 3 Module 3: Staff Leave Management
  await goto("/teacher/leave");
  await heading("Staff leave management");
  await screenshot("leave");
  await goto("/teacher/leave/apply");
  await heading("Apply for leave");
  await label("Reason for leave").fill("Attending academic symposium.");
  await click("Save draft");
  await heading("Staff leave management");
  await goto("/teacher/leave/leave-0");
  await heading("Approval timeline (Simulated)");

  // Phase 3 Module 4: Parent Communication & Meetings
  await goto("/teacher/communication");
  await heading("Parent communication");
  await screenshot("communication");
  await p
    .getByPlaceholder("Write a respectful, education-focused message to the parent/guardian…")
    .fill("Thank you, looking forward to sharing practice sheets.");
  await click("Record message");
  await headingOrText("Simulated message recorded locally");
  await goto("/teacher/communication/meetings");
  await heading("Parent-teacher meetings");

  // Phase 3 Module 5: Salary & Payslips
  await goto("/teacher/salary");
  await heading("Salary & payslips");
  await screenshot("salary");
  await p.getByRole("link", { name: "View payslip" }).first().click();
  await headingOrText("SAMPLE DEMONSTRATION PAYSLIP");

  // Phase 3 Module 6: Teacher Reports
  await goto("/teacher/reports");
  await heading("Teacher reports & activity");
  await screenshot("reports");
  await p.getByRole("tab", { name: "Academic reports" }).click();
  await heading("Class attendance & syllabus progress");
  await p.getByRole("tab", { name: "Professional records" }).click();
  await heading("Coordinator & management feedback (Read-only)");

  // Phase 3 Settings (Light / Dark / System + Language + Preferences)
  await goto("/teacher/settings");
  await click("System");
  await label("Interface language").selectOption("en-US");
  await headingOrText("Language preference saved");
  await click("Light");

  // Responsive checks across all 8 required viewport widths
  const routes = [
    "/teacher/dashboard",
    "/teacher/classes",
    "/teacher/classes/class-0",
    "/teacher/attendance",
    "/teacher/attendance/history",
    "/teacher/timetable",
    "/teacher/homework",
    "/teacher/homework/create",
    "/teacher/syllabus",
    "/teacher/syllabus/syl-class-0-math",
    "/teacher/examinations",
    "/teacher/examinations/exam-hy-c0",
    "/teacher/examinations/exam-hy-c0/marks",
    "/teacher/performance",
    "/teacher/performance/student/s-0-0",
    "/teacher/calendar",
    "/teacher/notices",
    "/teacher/notices/notice-1",
    "/teacher/notifications",
    "/teacher/tasks",
    "/teacher/tasks/create",
    "/teacher/tasks/task-0",
    "/teacher/my-attendance",
    "/teacher/my-attendance/history",
    "/teacher/my-attendance/corrections",
    "/teacher/leave",
    "/teacher/leave/apply",
    "/teacher/leave/leave-0",
    "/teacher/communication",
    "/teacher/communication/conv-0",
    "/teacher/communication/meetings",
    "/teacher/salary",
    "/teacher/salary/" + (await getFirstPayslipId(p)),
    "/teacher/reports",
    "/teacher/reports/academic",
    "/teacher/profile",
    "/teacher/settings",
    "/student",
    "/admin",
    "/clerk",
  ];
  for (const width of [320, 375, 390, 430, 768, 1024, 1440, 1920]) {
    await p.setViewportSize({ width, height: 900 });
    for (const route of routes) {
      await goto(route);
      await overflow(route, width);
      if (width === 390 && route === "/teacher/dashboard")
        await screenshot("mobile-dashboard");
      if (width === 390 && route === "/teacher/tasks")
        await screenshot("mobile-tasks");
      if (width === 390 && route === "/teacher/communication/conv-0")
        await screenshot("mobile-communication");
      if (width === 390 && route === "/teacher/my-attendance")
        await screenshot("mobile-attendance");
    }
    console.log(
      "Passed " + routes.length + " responsive route checks at " + width + "px",
    );
  }

  // Mobile navigation & Logout check
  await p.setViewportSize({ width: 375, height: 800 });
  await goto("/teacher/dashboard");
  await click("More");
  await p.getByRole("dialog").getByRole("link", { name: "My tasks" }).click();
  await heading("My tasks & responsibilities");
  await click("Open navigation");
  await p.getByRole("dialog").getByRole("button", { name: "Log out" }).click();
  await heading("Welcome back");

  assert.deepEqual(errors, []);
  console.log(
    "All Phase 1, 2 & 3 workflows, responsive checks (320-1920px), mobile navigation and console checks passed.",
  );
} catch (error) {
  console.error(
    "Failed at",
    p.url(),
    errors,
    (await p.locator("body").innerText()).slice(0, 1400),
  );
  await screenshot("failure");
  throw error;
} finally {
  await browser.close();
}

async function headingOrText(text) {
  await p.getByText(text, { exact: true }).first().waitFor();
}

async function getFirstPayslipId(page) {
  await page.goto(base + "/teacher/salary");
  await page.getByRole("link", { name: "View payslip" }).first().waitFor();
  const href = await page
    .getByRole("link", { name: "View payslip" })
    .first()
    .getAttribute("href");
  return href.split("/").pop();
}
