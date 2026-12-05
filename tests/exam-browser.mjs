import { chromium } from "playwright-core";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const base = process.env.TEST_URL || "http://127.0.0.1:5173";
const mac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const profile = await mkdtemp(join(tmpdir(), "mta-exam-qa-"));
const ctx = await chromium.launchPersistentContext(profile, {
  headless: true,
  acceptDownloads: true,
  executablePath:
    process.env.CHROME_PATH || (existsSync(mac) ? mac : undefined),
  channel: process.env.CHROME_PATH || existsSync(mac) ? undefined : "chrome",
  viewport: { width: 1440, height: 950 },
  reducedMotion: "reduce",
});

const p = await ctx.newPage();
p.setDefaultTimeout(12000);
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});

const goto = async (path) => {
  await p.goto(base + path);
  await p.locator("h1:visible,h2:visible").first().waitFor();
};

const login = async (id, pw) => {
  await goto("/teacher/login");
  await p.evaluate(async () => {
    (await import("/src/shared/services/authService.js")).authService.logout();
  });
  await goto("/teacher/login");
  await p.getByLabel("Email or employee ID", { exact: true }).fill(id);
  await p.getByPlaceholder("Enter your password").fill(pw);
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p
    .getByRole("heading", {
      name: id === "admin" ? "School overview" : "Dashboard overview",
      exact: true,
    })
    .waitFor();
};

const checkOverflow = async (route, width) => {
  await p.setViewportSize({ width, height: 900 });
  await p.evaluate(
    () =>
      new Promise((ok) =>
        requestAnimationFrame(() => requestAnimationFrame(ok)),
      ),
  );
  const delta = await p.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  assert.ok(delta <= 1, `${route} overflows at ${width}px by ${delta}px`);
};

try {
  // 1. Admin creates a multi-class examination via 5-step wizard
  await login("admin", "AdminDemo1");
  await goto("/admin/examinations");
  await p
    .getByRole("heading", { name: "Examination management", exact: true })
    .waitFor();

  await p.getByRole("link", { name: "Create examination", exact: true }).click();
  await p
    .getByRole("heading", { name: "Create examination", exact: true })
    .waitFor();

  await p
    .getByLabel("Examination name", { exact: true })
    .fill("E2E Term Evaluation 2026");
  await p.getByRole("button", { name: "Continue", exact: true }).click();

  // Step 2: Select Class VIII · Section A and Class IX · Section B
  await p
    .locator(".section-pick-card")
    .nth(0)
    .click();
  await p
    .locator(".section-pick-card")
    .nth(3)
    .click();
  await p.getByRole("button", { name: "Continue", exact: true }).click();

  // Step 3: Select all applicable subjects
  await p
    .getByRole("button", { name: "Select all applicable subjects", exact: true })
    .click();
  await p.getByRole("button", { name: "Continue", exact: true }).click();

  // Step 4: Verify auto-matched & unassigned warnings, then assign remaining to Super Admin
  await p.getByText("Matched", { exact: true }).first().waitFor();
  await p.getByText("Unassigned", { exact: true }).first().waitFor();
  const selects = p.locator(".wizard-allocation-step select");
  const selectCount = await selects.count();
  for (let i = 0; i < selectCount; i++) {
    const val = await selects.nth(i).inputValue();
    if (!val) await selects.nth(i).selectOption("admin-self");
  }
  await p.getByRole("button", { name: "Continue", exact: true }).click();

  // Step 5: Publish Examination
  await p
    .getByRole("button", { name: "Publish Examination", exact: true })
    .click();
  await p
    .getByRole("heading", { name: "E2E Term Evaluation 2026", exact: true })
    .waitFor();

  const examUrl = p.url();
  const examId = examUrl.split("/admin/examinations/")[1].split("/")[0];

  // 2. Teacher sees the published exam, enters marks, saves draft, and checks mobile view
  await login("MTA-014", "TeacherDemo1");
  await goto("/teacher/examinations");
  await p.getByText("E2E Term Evaluation 2026", { exact: true }).waitFor();

  // Find the first Enter marks link inside the E2E group
  const group = p.locator(".teacher-exam-group", {
    hasText: "E2E Term Evaluation 2026",
  });
  await group.getByRole("link", { name: "Enter marks", exact: true }).first().click();
  await p.locator(".marks-table tbody tr").first().waitFor();

  const firstInput = p
    .locator(".marks-table tbody tr")
    .first()
    .locator("input.mark-cell-input")
    .first();
  await firstInput.fill("88");
  await p.getByRole("button", { name: "Save draft", exact: true }).click();
  await p.getByText("Marks draft saved", { exact: true }).waitFor();

  // Switch to Student card view and back
  await p.getByRole("button", { name: "Student card", exact: true }).click();
  await p.getByRole("button", { name: "Next", exact: true }).click();
  await p.getByRole("button", { name: "Table", exact: true }).click();

  // 3. Admin checks Monitoring, enters marks directly, edits with reason, and downloads PDFs
  await login("admin", "AdminDemo1");
  await goto("/admin/examinations/monitoring");
  await p
    .locator("td", { hasText: "E2E Term Evaluation 2026" })
    .first()
    .waitFor();

  await goto(`/admin/examinations/${examId}`);
  await p.getByRole("tab", { name: "Student Marks", exact: true }).click();
  await p.locator(".marks-table tbody tr").first().waitFor();

  // Fill all students via Bulk fill, then Save & Approve
  await p.getByRole("button", { name: "Bulk fill", exact: true }).click();
  const dlg = p.getByRole("dialog");
  await dlg.locator('input[type="number"]').fill("76");
  await dlg.locator('button[type="submit"]').click();
  await p.getByRole("button", { name: "Save & Approve", exact: true }).click();
  await p.getByRole("button", { name: "Confirm & approve", exact: true }).click();
  await p.getByText("Marks saved and approved", { exact: true }).waitFor();

  // Results tab & PDF download verification
  await p.getByRole("tab", { name: "Results", exact: true }).click();
  await p.locator(".exam-results-wrap table tbody tr").first().waitFor();

  const [classPdfDownload] = await Promise.all([
    p.waitForEvent("download"),
    p
      .getByRole("button", {
        name: /Class result PDF/,
      })
      .click(),
  ]);
  assert.match(classPdfDownload.suggestedFilename(), /\.pdf$/);

  const [singlePdfDownload] = await Promise.all([
    p.waitForEvent("download"),
    p.getByRole("button", { name: "PDF", exact: true }).first().click(),
  ]);
  assert.match(singlePdfDownload.suggestedFilename(), /\.pdf$/);

  // 4. Responsive checks across all 8 required viewport widths
  const adminRoutes = [
    "/admin/examinations",
    "/admin/examinations/monitoring",
    "/admin/examinations/results",
    "/admin/examinations/settings",
    "/admin/examinations/create",
    `/admin/examinations/${examId}`,
  ];
  const widths = [320, 375, 390, 430, 768, 1024, 1440, 1920];
  for (const route of adminRoutes) {
    await goto(route);
    for (const w of widths) {
      await checkOverflow(route, w);
    }
  }

  await login("MTA-014", "TeacherDemo1");
  const teacherRoutes = [
    "/teacher/examinations",
    "/teacher/examinations/exam-hy-c0",
    "/teacher/examinations/exam-hy-c0/marks",
  ];
  for (const route of teacherRoutes) {
    await goto(route);
    for (const w of widths) {
      await checkOverflow(route, w);
    }
  }

  assert.deepEqual(errors, []);
  console.log(
    "Verified Admin & Teacher Examination E2E flow, PDF downloads, and 9 routes across 8 responsive widths with 0 errors.",
  );
} catch (err) {
  console.error("Failed at", p.url(), "errors:", errors);
  console.error("Visible text:", await p.locator("body").innerText().catch(() => ""));
  throw err;
} finally {
  await ctx.close();
  await rm(profile, { recursive: true, force: true });
}
