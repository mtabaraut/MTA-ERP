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

const profile = await mkdtemp(join(tmpdir(), "mta-clerk-test-"));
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
      path: join(dir, `clerk-${name}.png`),
      animations: "disabled",
    });
  }
};

try {
  // 1. Login at /clerk/login via Demo Clerk button
  await goto("/clerk/login");
  await p.getByRole("button", { name: "Open demo dashboard", exact: true }).click();
  await p.waitForURL("**/clerk/dashboard");
  await p.locator("h1").filter({ hasText: "Welcome back" }).waitFor();

  // 2. Register a new student through multi-step Clerk registration form
  await goto("/clerk/students/register");
  await p.getByPlaceholder("Enter full name").fill("Browser Test Student");
  await p.getByRole("button", { name: "Continue", exact: true }).click();
  await p.getByPlaceholder("Defaults to Father/Mother if set").fill("Rakesh Kumar");
  await p.getByPlaceholder("10-digit mobile e.g. 9810112233").fill("9810556677");
  await p.getByRole("button", { name: "Continue", exact: true }).click();
  await p.getByRole("button", { name: "Continue", exact: true }).click();
  await p.getByRole("button", { name: "Complete Registration", exact: true }).click();
  await p.waitForURL("**/clerk/students/**");
  await p.locator("h1").filter({ hasText: "Browser Test Student" }).waitFor();

  // 3. Collect fee payment & trigger PDF receipt download
  await goto("/clerk/fees/collect");
  await p.getByPlaceholder("e.g. 4200").fill("1500");
  await p.getByPlaceholder("Enter reference ID").fill("UPI-E2E-101");
  await p.getByRole("button", { name: "Confirm Payment & Issue Receipt", exact: true }).click();
  await p.getByText(/Receipt Generated:/).waitFor();

  const dlPromise = p.waitForEvent("download");
  await p.getByRole("button", { name: "Download Receipt (A4)", exact: true }).click();
  const dl = await dlPromise;
  assert.ok(dl.suggestedFilename().endsWith(".pdf"));

  // 4. Visit core Clerk pages
  const clerkPaths = [
    "/clerk/students",
    "/clerk/admissions",
    "/clerk/parents",
    "/clerk/documents",
    "/clerk/fees/dashboard",
    "/clerk/fees/accounts",
    "/clerk/fees/structures",
    "/clerk/fees/instalments",
    "/clerk/fees/outstanding",
    "/clerk/fees/payments",
    "/clerk/fees/receipts",
    "/clerk/fees/concessions",
    "/clerk/fees/daily-collection",
    "/clerk/fees/reports",
    "/clerk/teachers",
    "/clerk/timetable",
    "/clerk/examinations",
    "/clerk/examinations/schedules",
    "/clerk/examinations/marks",
    "/clerk/examinations/results",
    "/clerk/attendance/students",
    "/clerk/attendance/staff",
    "/clerk/certificates",
    "/clerk/id-cards",
    "/clerk/notices",
    "/clerk/calendar",
    "/clerk/reports",
    "/clerk/my-requests",
    "/clerk/activity",
    "/clerk/profile",
    "/clerk/settings",
  ];

  for (const path of clerkPaths) {
    await goto(path);
    const overflow = await p.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    assert.ok(
      overflow <= 1,
      `Desktop overflow at ${path}: ${overflow}px`,
    );
  }

  // 5. Dark mode toggle check
  await goto("/clerk/dashboard");
  await p.getByRole("button", { name: /dark|light|theme/i }).first().click();
  await snap("dashboard-dark");

  // 6. Responsive audit across all 8 required viewports
  const viewports = [320, 375, 390, 430, 768, 1024, 1440, 1920];
  for (const width of viewports) {
    await p.setViewportSize({ width, height: 844 });
    for (const checkPath of ["/clerk/dashboard", "/clerk/students", "/clerk/fees/collect"]) {
      await goto(checkPath);
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      assert.ok(
        overflow <= 1,
        `Horizontal overflow (${overflow}px) at width=${width}px on ${checkPath}`,
      );
    }
  }
  await p.setViewportSize({ width: 1440, height: 960 });

  // 7. Log out cleanly via visible Clerk Log out button, then Admin Portal Access -> Preview Mode
  await p.getByRole("button", { name: "Log out", exact: true }).first().click();
  await p.waitForURL("**/clerk/login");
  await goto("/admin/login");
  await p.getByRole("button", { name: "Open demo dashboard", exact: true }).click();
  await p.waitForURL("**/admin/dashboard");
  await goto("/admin/portal-access");
  await p.getByRole("button", { name: "Open Clerk Portal", exact: true }).click();
  await p.waitForURL("**/clerk/dashboard");
  await p.getByText(/Preview Mode/).waitFor();
  await p.getByRole("button", { name: "Exit portal view", exact: true }).click();
  await p.waitForURL("**/admin/portal-access");

  assert.equal(errors.length, 0, "Browser errors detected:\n" + errors.join("\n"));
  console.log("Clerk Browser E2E + 8-Viewport Responsive Audit PASSED cleanly.");
} catch (err) {
  console.error("FAILURE URL:", p.url());
  console.error("BROWSER ERRORS:", errors);
  console.error("VISIBLE HEADINGS:", await p.locator("h1,h2").allTextContents().catch(() => []));
  throw err;
} finally {
  await ctx.close();
  await rm(profile, { recursive: true, force: true });
}
