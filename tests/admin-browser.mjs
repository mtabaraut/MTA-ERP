import { chromium } from "playwright-core";
import { existsSync, mkdirSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const base = process.env.TEST_URL || "http://127.0.0.1:5173";
const mac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const options = {
  headless: true,
  executablePath:
    process.env.CHROME_PATH || (existsSync(mac) ? mac : undefined),
  channel: process.env.CHROME_PATH || existsSync(mac) ? undefined : "chrome",
  viewport: { width: 1440, height: 960 },
  reducedMotion: "reduce",
};
const profile = await mkdtemp(join(tmpdir(), "mta-admin-test-"));
let ctx = await chromium.launchPersistentContext(profile, options),
  p = await ctx.newPage();
const errors = [];
function observe(page) {
  page.setDefaultTimeout(7000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
}
observe(p);
const goto = async (path) => {
  await p.goto(base + path);
  await p.locator("h1:visible,h2:visible").first().waitFor();
};
const heading = (s) =>
  p.getByRole("heading", { name: s, exact: true }).first().waitFor();
const button = (s, scope = p) =>
  scope.getByRole("button", { name: s, exact: true });
const snap = async (name) => {
  const dir = process.env.SCREENSHOTS || join(tmpdir(), "mta-admin-qa");
  if (dir) {
    mkdirSync(dir, { recursive: true });
    await p.screenshot({
      path: join(dir, "admin-" + name + ".png"),
      animations: "disabled",
    });
  }
};
const logout = async () => {
  await p.evaluate(async () => {
    (await import("/src/shared/services/authService.js")).authService.logout();
  });
};
async function login(id, pw) {
  await goto("/teacher/login");
  await p.getByLabel("Email or employee ID", { exact: true }).fill(id);
  await p.getByPlaceholder("Enter your password").fill(pw);
  await button("Sign in").click();
}
try {
  await goto("/admin/dashboard");
  await heading("Welcome back");
  await p.getByLabel("Login ID", { exact: true }).fill("admin");
  await p.getByPlaceholder("Enter your password").fill("AdminDemo1");
  await button("Sign in").click();
  await heading("School overview");
  await snap("desktop");
  await p.setViewportSize({ width: 1440, height: 960 });
  await goto("/admin/dashboard");
  await button("Switch to dark mode").click();
  await p.waitForFunction(
    () => document.documentElement.dataset.theme === "dark",
  );
  await p.waitForTimeout(300);
  await snap("dark");
  await p.reload();
  await heading("School overview");
  assert.equal(await p.locator("html").getAttribute("data-theme"), "dark");
  await button("Switch to light mode").click();
  await goto("/admin/teachers/create");
  let dlg = p.getByRole("dialog");
  await dlg
    .getByLabel("Full name", { exact: true })
    .fill("Demo Integration Teacher");
  await button("Continue", dlg).click();
  await dlg.getByLabel("Department", { exact: true }).fill("Mathematics");
  await button("Continue", dlg).click();
  await button("Continue", dlg).click();
  await button("Continue", dlg).click();
  await button("Confirm and create", dlg).click();
  await heading("Account credentials");
  const loginId = await dlg
      .locator(".credential-line strong")
      .nth(0)
      .textContent(),
    pw = await dlg.locator(".credential-line strong").nth(1).textContent();
  await button("Done", dlg).click();
  await logout();
  await login(loginId, pw);
  await heading("Dashboard overview");
  await goto("/teacher/profile");
  await p
    .getByText("Demo Integration Teacher", { exact: true })
    .first()
    .waitFor();
  await goto("/admin/dashboard");
  assert.match(p.url(), /teacher\/dashboard/);
  await goto("/teacher/attendance");
  await p.getByText("No assigned classes", { exact: true }).waitFor();
  await goto("/teacher/homework/create");
  await p.getByText("No assigned classes", { exact: true }).waitFor();
  await logout();
  await login("admin", "AdminDemo1");
  await heading("School overview");
  const choose = (label, text) =>
    dlg.getByLabel(label, { exact: true }).selectOption({ label: text });
  const advance = () => button("Continue", dlg).click();
  const commit = async () => {
    await advance();
    await button("Confirm and create", dlg).click();
    await dlg.waitFor({ state: "hidden" });
  };
  await goto("/admin/classes/create");
  await dlg.getByLabel("Name", { exact: true }).fill("Class IX Test");
  await choose("Section", "A");
  await commit();
  await goto("/admin/subjects/create");
  await dlg.getByLabel("Name", { exact: true }).fill("Mathematics Test");
  await commit();
  await goto("/admin/teacher-allocation/create");
  await choose("Teacher", "Demo Integration Teacher");
  await choose("Class and section", "Class IX Test · A");
  await choose("Subject", "Mathematics Test");
  await choose("Responsibility", "Class Teacher");
  await commit();
  await goto("/admin/students/register");
  await dlg
    .getByLabel("Full name", { exact: true })
    .fill("Demo Integration Student");
  await advance();
  await dlg
    .getByLabel("Guardian name", { exact: true })
    .fill("Demo Integration Guardian");
  await dlg
    .getByLabel("Student mobile number (unique Student ID)", { exact: true })
    .fill("9810556677");
  await advance();
  await choose("Class and section", "Class IX Test · A");
  await advance();
  await advance();
  await advance();
  await button("Confirm and create", dlg).click();
  await heading("Account credentials");
  await button("Done", dlg).click();
  await goto("/admin/tasks/create");
  await choose("Primary teacher", "Demo Integration Teacher");
  await dlg
    .getByLabel("Title", { exact: true })
    .fill("Review integration workbook");
  await commit();
  const created = await p.evaluate(async (loginId) => {
    const db = (
      await import("/src/shared/services/adminService.js")
    ).readAdminWorkspace();
    return {
      teacher: db.users.find((u) => u.loginId === loginId).profileId,
      cls: db.classes.find((c) => c.name === "Class IX Test").id,
      student: db.students.find((s) => s.name === "Demo Integration Student")
        .id,
      task: db.tasks.find((t) => t.title === "Review integration workbook").id,
    };
  }, loginId);
  await goto("/admin/portal-access?teacher=" + created.teacher);
  await button("Open Teacher Portal").click();
  await heading("Dashboard overview");
  await p.getByText(/Preview Mode · Demo Integration Teacher/).waitFor();
  await goto("/teacher/classes");
  await p
    .getByText(/Class IX Test/)
    .first()
    .waitFor();
  await goto("/teacher/classes/" + created.cls);
  await p
    .getByText("Demo Integration Student", { exact: true })
    .first()
    .waitFor();
  await goto("/teacher/tasks/" + created.task);
  await button("Exit portal view").click();
  await heading("Portal access");
  await p.getByLabel("Select teacher").selectOption(created.teacher);
  await p.getByRole("radio").nth(1).check();
  await button("Open Teacher Portal").click();
  await heading("Dashboard overview");
  await p.getByText(/Administrative Mode · Demo Integration Teacher/).waitFor();
  await goto("/teacher/tasks/" + created.task);
  await button("Start task").click();
  await p.getByText("In Progress", { exact: true }).first().waitFor();
  await button("Return to Admin Portal").click();
  await heading("School overview");
  await goto("/admin/audit-logs");
  await p
    .getByText("Demo Integration Teacher", { exact: true })
    .first()
    .waitFor();
  await ctx.close();
  ctx = await chromium.launchPersistentContext(profile, options);
  p = await ctx.newPage();
  observe(p);
  await goto("/admin/teachers");
  await p.getByText("Demo Integration Teacher", { exact: true }).waitFor();
  await logout();
  await login(loginId, pw);
  await heading("Dashboard overview");
  await goto("/teacher/attendance");
  await p
    .getByText("Demo Integration Student", { exact: true })
    .first()
    .waitFor();
  await logout();
  await login("admin", "AdminDemo1");
  await heading("School overview");
  await goto("/admin/portal-access");
  await p
    .getByLabel("Student or clerk")
    .selectOption("student/" + created.student);
  await button("Preview portal").click();
  await heading("Student Portal");
  await p.getByText("Preview Mode · Demo Integration Student").waitFor();
  await button("Exit portal view").click();
  await heading("Portal access");
  const routes = [
    "dashboard",
    "approvals",
    "users",
    "teachers",
    "clerks",
    "students",
    "roles",
    "academic-sessions",
    "classes",
    "sections",
    "subjects",
    "teacher-allocation",
    "timetable",
    "syllabus",
    "chapters",
    "topics",
    "lesson-plans",
    "examinations",
    "homework",
    "attendance/students",
    "attendance/staff",
    "attendance/corrections",
    "tasks",
    "leave",
    "payroll",
    "professional-records",
    "notices",
    "calendar",
    "notifications",
    "reports",
    "audit-logs",
    "portal-access",
    "settings",
    "account",
    "teachers/create",
    "students/register",
    "tasks/create",
  ];
  const widths = [320, 375, 390, 430, 768, 1024, 1440, 1920];
  for (const route of routes) {
    await goto("/admin/" + route);
    await p.locator("#admin-main h1").waitFor();
    if (route.endsWith("/create") || route.endsWith("/register"))
      await p.getByRole("dialog").waitFor();
    for (const width of widths) {
      await p.setViewportSize({ width, height: 900 });
      await p.evaluate(
        () =>
          new Promise((ok) =>
            requestAnimationFrame(() => requestAnimationFrame(ok)),
          ),
      );
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      assert.ok(
        overflow <= 1,
        route + " overflows at " + width + " by " + overflow,
      );
      if (width === 390 && route === "dashboard") await snap("mobile");
    }
  }
  console.log(
    routes.length + " Admin routes checked at " + widths.join(", ") + "px.",
  );
  // A session-only teacher tab keeps its identity alongside the remembered admin.
  const other = await ctx.newPage();
  observe(other);
  await other.goto(base + "/teacher/login");
  await other.evaluate(
    async ({ loginId, pw }) => {
      await (
        await import("/src/shared/services/authService.js")
      ).authService.login(loginId, pw, false);
    },
    { loginId, pw },
  );
  await other.goto(base + "/teacher/classes/" + created.cls);
  await other
    .getByText("Demo Integration Student", { exact: true })
    .first()
    .waitFor();
  await p.evaluate(async (cls) => {
    await (
      await import("/src/shared/services/adminService.js")
    ).registerPerson("student", {
      name: "Demo Cross Tab Student",
      classId: cls,
    });
  }, created.cls);
  await other
    .getByText("Demo Cross Tab Student", { exact: true })
    .first()
    .waitFor();
  await other.goto(base + "/teacher/tasks/" + created.task);
  await other
    .getByLabel("Completion notes (required to submit)")
    .fill("Workbook checked against the class register.");
  await other
    .getByRole("button", { name: "Submit for review", exact: true })
    .click();
  await other.getByText("Submitted", { exact: true }).first().waitFor();
  await goto("/admin/approvals");
  await button("View Review integration workbook").click();
  await button("Review submission", p.getByRole("dialog")).click();
  await p.getByLabel("Review remarks").fill("Workbook approved after review.");
  await button("Confirm", p.getByRole("dialog")).click();
  await other.getByText("Completed", { exact: true }).first().waitFor();
  await other
    .getByText("Workbook approved after review.", { exact: true })
    .waitFor();
  await p.evaluate(async (teacher) => {
    const s = await import("/src/shared/services/adminService.js");
    const user = s
      .readAdminWorkspace()
      .users.find((u) => u.profileId === teacher);
    await s.manageAccount(
      user.id,
      "status",
      "Inactive",
      "Verify access revocation",
    );
  }, created.teacher);
  await other.waitForURL("**/teacher/login");
  await other.close();
  await goto("/admin/teachers");
  await p
    .getByText("Demo Integration Teacher", { exact: true })
    .first()
    .waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Verified registration, teacher login, role routing, allocation, student roster, both portal modes, attributed action, browser restart, themes and console.",
  );
} catch (error) {
  console.error("At", p.url(), "errors", errors);
  await snap("failure");
  throw error;
} finally {
  await ctx.close();
  await rm(profile, { recursive: true, force: true });
}
