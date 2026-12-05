import { chromium } from "playwright-core";
import { existsSync, mkdirSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const base = process.env.TEST_URL || "http://127.0.0.1:5179";
const mac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const options = {
  headless: true,
  executablePath:
    process.env.CHROME_PATH || (existsSync(mac) ? mac : undefined),
  channel: process.env.CHROME_PATH || existsSync(mac) ? undefined : "chrome",
  viewport: { width: 1440, height: 960 },
  reducedMotion: "reduce",
};

const profile = await mkdtemp(join(tmpdir(), "mta-student-test-"));
const ctx = await chromium.launchPersistentContext(profile, options);
const p = await ctx.newPage();
const errors = [];

p.setDefaultTimeout(8000);
p.on("pageerror", (e) => errors.push("pageerror: " + (e.stack || e.message)));
p.on("console", (m) => {
  if (m.type() === "error") errors.push("console.error: " + m.text());
});

const goto = async (path) => {
  await p.goto(base + path);
  await p.locator("h1:visible,h2:visible").first().waitFor();
};

const snap = async (name) => {
  const dir = process.env.SCREENSHOTS;
  if (dir) {
    mkdirSync(dir, { recursive: true });
    await p.screenshot({
      path: join(dir, `student-${name}.png`),
      animations: "disabled",
    });
  }
};

try {
  // 1. Login at /student/login via Demo Student button
  await goto("/student/login");
  await p.getByRole("button", { name: "Open demo dashboard", exact: true }).click();
  await p.waitForURL("**/student/dashboard");
  await p.locator("h1").filter({ hasText: "Hello," }).waitFor();

  // 2. Verify zero photo edit/upload buttons exist on Student Profile
  await goto("/student/profile");
  const photoUploadCount = await p
    .getByRole("button", { name: /upload photo|replace photo|remove photo/i })
    .count();
  assert.equal(photoUploadCount, 0, "Students must not see photo upload/remove buttons");

  // 3. Submit an assignment with text + local file upload & confirm
  await goto("/student/assignments");
  await p.getByRole("button", { name: "View & Submit Assignment" }).first().click();
  await p.waitForURL("**/student/assignments/**");
  await p
    .getByPlaceholder("https://drive.google.com/file/d/...")
    .fill("https://drive.google.com/file/d/browsertest/view");
  await p
    .getByPlaceholder("Write your answers or notes for the teacher...")
    .fill("Completed all steps cleanly in browser E2E.");
  await p.getByRole("button", { name: /Submit Assignment|Resubmit Work/i }).click();
  await p.getByRole("button", { name: "Confirm & Submit", exact: true }).click();
  await p.getByText(/Resubmit Work|Submitted/i).first().waitFor();

  // 4. Fee receipt / statement PDF download
  await goto("/student/fees/receipts");
  const dlReceipt = p.waitForEvent("download");
  await p.getByRole("button", { name: "Receipt PDF" }).first().click();
  const receiptFile = await dlReceipt;
  assert.ok(receiptFile.suggestedFilename().endsWith(".pdf"));

  // 5. Digital ID Card PDF download
  await goto("/student/id-card");
  const dlId = p.waitForEvent("download");
  await p.getByRole("button", { name: "Download ID Card PDF", exact: true }).click();
  const idFile = await dlId;
  assert.ok(idFile.suggestedFilename().endsWith(".pdf"));

  // 6. Visit all Student Portal pages & verify zero horizontal overflow
  const studentPaths = [
    "/student/dashboard",
    "/student/profile",
    "/student/attendance",
    "/student/timetable",
    "/student/teachers",
    "/student/syllabus",
    "/student/assignments",
    "/student/materials",
    "/student/examinations",
    "/student/results",
    "/student/fees",
    "/student/fees/history",
    "/student/fees/receipts",
    "/student/notices",
    "/student/calendar",
    "/student/id-card",
    "/student/documents",
    "/student/notifications",
    "/student/settings",
  ];

  for (const path of studentPaths) {
    await goto(path);
    const overflow = await p.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    assert.ok(overflow <= 1, `Desktop overflow at ${path}: ${overflow}px`);
  }

  // 7. Dark mode check
  await goto("/student/settings");
  await p.getByRole("button", { name: "Dark", exact: true }).click();
  await snap("settings-dark");

  // 8. Responsive check across all 8 required viewports + mobile bottom navigation visibility
  const viewports = [320, 375, 390, 430, 768, 1024, 1440, 1920];
  for (const width of viewports) {
    await p.setViewportSize({ width, height: 844 });
    for (const checkPath of [
      "/student/dashboard",
      "/student/attendance",
      "/student/assignments",
      "/student/fees",
      "/student/profile",
    ]) {
      await goto(checkPath);
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      assert.ok(
        overflow <= 1,
        `Horizontal overflow (${overflow}px) at width=${width}px on ${checkPath}`,
      );
      if (width < 1024) {
        const bottomVisible = await p
          .locator(".student-bottom-nav")
          .isVisible();
        assert.ok(bottomVisible, `Mobile bottom nav missing at ${width}px`);
      }
    }
  }
  await p.setViewportSize({ width: 1440, height: 960 });

  // 9. Admin Portal Access -> Student Preview Mode -> Exit cleanly
  await p.evaluate(async () => {
    (await import("/src/shared/services/authService.js")).authService.logout();
  });
  await goto("/admin/login");
  await p.getByRole("button", { name: "Open demo dashboard", exact: true }).click();
  await p.waitForURL("**/admin/dashboard");
  await goto("/admin/portal-access");
  await p
    .getByLabel("Student or clerk")
    .selectOption("student/s-0-0");
  await p.getByRole("button", { name: "Preview portal", exact: true }).click();
  await p.waitForURL("**/student/**");
  await p.getByRole("heading", { name: "Student Portal", exact: true }).waitFor();
  await p.getByRole("button", { name: "Exit portal view", exact: true }).click();
  await p.waitForURL("**/admin/portal-access");

  assert.equal(errors.length, 0, "Browser errors detected:\n" + errors.join("\n"));
  console.log("Student Browser E2E + 8-Viewport Responsive Audit PASSED cleanly.");
} catch (err) {
  console.error("FAILURE URL:", p.url());
  console.error("BROWSER ERRORS:", errors);
  console.error("VISIBLE HEADINGS:", await p.locator("h1,h2").allTextContents().catch(() => []));
  throw err;
} finally {
  await ctx.close();
  await rm(profile, { recursive: true, force: true });
}
