import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const steps = (page: Page) => page.getByRole("navigation", { name: "Steps" });
const stepTitle = (page: Page) => page.locator("#step-title");
const next = (page: Page) => page.getByRole("button", { name: /^Next: / });

/** axe-core on the current screen: no serious or critical WCAG 2.1 A/AA problems. */
async function axe(page: Page, where: string) {
  await page.addScriptTag({ content: AXE });
  const v = await page.evaluate(async () => {
    const r = await (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: { id: string; impact: string; nodes: unknown[] }[] }> } }).axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
    return r.violations.filter((x) => x.impact === "serious" || x.impact === "critical").map((x) => `${x.id} (${x.nodes.length})`);
  });
  expect(v, where).toEqual([]);
}
const noSideScroll = async (page: Page, where: string) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), where).toBeLessThanOrEqual(0);

test("/revenue-gtm-demo is public and walks all eight steps, offline, with no network calls", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext();
  // Block everything except the page itself and its static files; the visit beacon is the site's, not the demo's.
  const calls: string[] = [];
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    const own = u.origin === new URL(baseURL!).origin && (u.pathname === "/revenue-gtm-demo" || u.pathname.startsWith("/_next/") || u.pathname.startsWith("/images/") || u.pathname === "/favicon.ico");
    if (own) return route.continue();
    if (u.pathname !== "/api/visit") calls.push(u.href);
    return route.abort();
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/revenue-gtm-demo");
  await expect(page).toHaveURL(/\/revenue-gtm-demo$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Same AI. Same question.");
  await expect(page.getByTestId("pii-badge")).toHaveText(/PII removed: \d+/);
  await expect(steps(page).getByRole("button")).toHaveCount(8);

  // 1 Discover
  await expect(stepTitle(page)).toHaveText("Discover");
  await expect(page.getByText("Industry: B2B SaaS sales")).toBeVisible();
  await expect(page.getByText("Two meanings in use")).toBeVisible();
  await next(page).click();
  // 2 Context database
  await expect(stepTitle(page)).toHaveText("Context database");
  for (const t of ["Concepts (5)", "Entities", "Rules (11)", "Metrics", "Versions"]) await expect(page.getByRole("heading", { name: t })).toBeVisible();
  await next(page).click();
  // 3 Sources: 11, each with an owner and a date
  await expect(stepTitle(page)).toHaveText("Sources");
  await expect(page.getByRole("list", { name: "Sources" }).getByRole("listitem")).toHaveCount(11);
  await expect(page.getByText(/Owner: RevOps \(Rae Lind\)/).first()).toBeVisible();
  await next(page).click();
  // 4 Tag & extract: facts with trust grades, and the graph
  await expect(stepTitle(page)).toHaveText("Tag & extract");
  await expect(page.getByRole("img", { name: "Fragment graph" })).toBeVisible();
  await expect(page.getByText("Trust A").first()).toBeVisible();
  await next(page).click();
  // 5 Health & readiness: all 10 traps found, each with evidence; resolving raises readiness
  await expect(stepTitle(page)).toHaveText("Health & readiness");
  const traps = page.getByRole("list", { name: "Traps" }).getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3 }) });
  await expect(traps).toHaveCount(10);
  await expect(page.getByText("Traps found:")).toContainText("10 of 10");
  const before = Number(await page.getByRole("status").filter({ hasText: "out of 100" }).locator("div").first().textContent());
  await page.getByRole("button", { name: "Resolve all with AI" }).click();
  await expect(page.getByText("Resolved with AI:")).toHaveCount(10);
  const after = Number(await page.getByRole("status").filter({ hasText: "out of 100" }).locator("div").first().textContent());
  expect(after).toBeGreaterThan(before);
  await next(page).click();
  // 6 Retrieval & answer: both scored by the checker
  await expect(stepTitle(page)).toHaveText("Retrieval & answer");
  await expect(page.getByTestId("score-generic")).toHaveText(/^[0-3]\/10$/);
  await expect(page.getByTestId("score-grounded")).toHaveText(/^(9|10)\/10$/);
  await next(page).click();
  // 7 Learning & memory
  await expect(stepTitle(page)).toHaveText("Learning & memory");
  await next(page).click();
  // 8 Review & launch
  await expect(stepTitle(page)).toHaveText("Review & launch");
  await expect(page.getByTestId("metrics-panel")).toBeVisible();
  await expect(page.getByText("Traps caught")).toBeVisible();
  await expect(page.getByText(/^Illustrative:/)).toBeVisible();
  expect(errors).toEqual([]);
  expect(calls).toEqual([]);
  await ctx.close();
});

test("Skip to Step 6: four skills, generic against grounded, scores computed, and every surface tab", async ({ page }) => {
  await page.goto("/revenue-gtm-demo");
  await page.getByTestId("skip-6").click();
  await expect(stepTitle(page)).toHaveText("Retrieval & answer");
  const skills = page.getByRole("radiogroup", { name: "Skill" }).getByRole("radio");
  await expect(skills).toHaveCount(4);
  for (let i = 0; i < 4; i++) {
    await skills.nth(i).click();
    await expect(page.getByTestId("score-generic")).toHaveText(/^[0-3]\/10$/);
    await expect(page.getByTestId("score-grounded")).toHaveText(/^(9|10)\/10$/);
  }
  // The checks are shown, with reasons.
  await page.getByTestId("score-grounded").click();
  await expect(page.getByText("Every line has a citation").last()).toBeVisible();
  // Every grounded line has its sources.
  const grounded = page.getByTestId("col-grounded");
  const lines = grounded.getByRole("list", { name: "Grounded answer lines" }).getByRole("listitem").filter({ has: page.locator("p") });
  const n = await lines.count();
  expect(n).toBeGreaterThan(5);
  for (let i = 0; i < n; i++) await expect(lines.nth(i).locator("summary").first()).toContainText(/Sources \(\d+\)/);
  // Surfaces: same facts, different length; the "I don't know" survives each.
  for (const [tab, check] of [["Web", "surface-web"], ["Slack", "surface-slack"], ["Email", "surface-email"], ["Mobile", "surface-mobile"], ["Voice", "surface-voice"]] as const) {
    await grounded.getByRole("tab", { name: tab }).click();
    const panel = page.getByTestId(check);
    await expect(panel).toBeVisible();
    await expect(panel).toContainText(tab === "Voice" ? "I'm not sure" : "I don't know");
  }
  await grounded.getByRole("tab", { name: "Voice" }).click();
  await expect(page.getByTestId("surface-voice")).toContainText(/about \d+ seconds/);
  await grounded.getByRole("tab", { name: "Email" }).click();
  await expect(page.getByTestId("surface-email")).toContainText("Subject:");
  await expect(page.getByTestId("surface-email")).toContainText(/Sources \(\d+\)/);
  // What changed, and the I don't know cases with owners.
  await page.getByRole("tab", { name: "What changed" }).click();
  await expect(page.getByText(/Changed the rep's number with no reason written down/)).toBeVisible();
  await page.getByRole("tab", { name: "I don't know" }).click();
  await expect(page.getByTestId("abstain-card")).toHaveCount(4);
  for (const owner of ["Ines Iqbal", "Gia Gold", "Rae Lind", "Lea Moreau"]) await expect(page.getByTestId("abstain-card").getByText(new RegExp(`Owner:.*${owner}`)).first()).toBeVisible();
});

test("persona switch: a rep gets rep questions, sees only their own deals, and is refused another rep's deal", async ({ page }) => {
  await page.goto("/revenue-gtm-demo");
  await page.getByRole("radio", { name: /Rep · Alex Abara/ }).first().check({ force: true });
  await page.getByTestId("skip-6").click();
  await page.getByRole("tab", { name: "Questions" }).click();
  const qs = page.getByRole("group", { name: "Rep questions" }).getByRole("button");
  await expect(qs).toHaveText(["What changed in Orbitline this week?", "Who do I still need to win over?", "Draft my follow-up.", "Is my 32% discount OK?"]);
  await qs.nth(3).click();
  await expect(page.getByTestId("col-grounded").getByTestId("grade")).toHaveText("Matches the expected answer");
  await expect(page.getByTestId("col-generic").getByTestId("grade")).toHaveText("Wrong against the expected answer");
  await page.getByLabel("Ask your own question").fill("What changed in Meridian this week?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByTestId("col-grounded")).toContainText("Sorry, I can't share deals for Meridian Health Partners with you. They belong to Cam Costa.");
  // Finance sees discount detail on the manager's question; the manager does not.
  await steps(page).getByRole("button").nth(0).click();
  await page.getByRole("radio", { name: /Manager · Mo Marsh/ }).first().check({ force: true });
  await page.getByTestId("skip-6").click();
  await page.getByRole("tab", { name: "Questions" }).click();
  await page.getByRole("button", { name: "Which Commit deals are at risk?" }).click();
  await page.getByRole("radio", { name: /Finance · Lea Moreau/ }).last().check({ force: true });
  await expect(page.getByTestId("col-grounded")).toContainText("Only 15% is approved");
  await page.getByRole("radio", { name: /Manager · Mo Marsh/ }).last().check({ force: true });
  await expect(page.getByTestId("col-grounded")).toContainText("Finance and the deal owner can see the numbers");
});

test("thumbs-down and a hint become an approved rule, and accuracy rises", async ({ page }) => {
  await page.goto("/revenue-gtm-demo");
  await steps(page).getByRole("button").nth(6).click();
  await expect(stepTitle(page)).toHaveText("Learning & memory");
  await expect(page.getByText(/I can't give one number yet/)).toBeVisible();
  await expect(page.getByTestId("accuracy-2")).toContainText("Teach a rule in Step 7");
  const ctx = (await page.getByTestId("accuracy-1").textContent())!;
  await page.getByRole("button", { name: /No$/ }).click();
  await page.getByRole("button", { name: "ARR = finance definition" }).click();
  await page.getByRole("button", { name: "Send feedback" }).click();
  await expect(page.getByText(/Proposed rule: ARR means the finance definition/)).toBeVisible();
  await page.getByRole("button", { name: "Approve as Lea Moreau" }).click();
  await expect(page.getByText(/R1: ARR means the finance definition/)).toBeVisible();
  await expect(page.getByTestId("accuracy-2")).toContainText("100% (24 of 24 right)");
  expect(ctx).toMatch(/92% \(22 of 24 right, 2 safe/);
  await expect(page.getByText(/\$270,000 of new ARR this quarter/)).toBeVisible();
  await expect(page.getByText(/The rule fixed 2 answers/)).toBeVisible();
});

test("keyboard only: skip ahead, switch tabs with arrows, go back, open Why this step", async ({ page }) => {
  await page.goto("/revenue-gtm-demo");
  // Tab through the header until "Skip to Step 6" has focus.
  for (let i = 0; i < 8 && !(await page.getByTestId("skip-6").evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(page.getByTestId("skip-6")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(stepTitle(page)).toHaveText("Retrieval & answer");
  await expect(stepTitle(page)).toBeFocused();
  await page.getByRole("tab", { name: "Skills" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Questions" })).toBeFocused();
  await expect(page.getByRole("tab", { name: "Questions" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "Why this step?" }).focus();
  await page.keyboard.press("Enter");
  const dlg = page.getByRole("dialog");
  await expect(dlg).toBeVisible();
  await expect(dlg).toContainText("In Keyline's forecast week");
  await expect(dlg).toContainText("Plain RAG:");
  await page.keyboard.press("Escape");
  await expect(dlg).toBeHidden();
  await page.getByRole("button", { name: "Back" }).focus();
  await page.keyboard.press("Enter");
  await expect(stepTitle(page)).toHaveText("Health & readiness");
});

test("every step passes axe (WCAG 2.1 AA, no serious issues)", async ({ page }) => {
  await page.goto("/revenue-gtm-demo");
  for (let n = 0; n < 8; n++) {
    await steps(page).getByRole("button").nth(n).click();
    await expect(page.locator("#step-title")).toBeVisible();
    if (n >= 6) await page.waitForTimeout(800);
    await axe(page, `step ${n + 1}`);
  }
});

test.describe("phone width (360px)", () => {
  test.use({ viewport: { width: 360, height: 780 } });
  test("no step scrolls sideways, and the Slack and mobile previews fit", async ({ page }) => {
    await page.goto("/revenue-gtm-demo");
    for (let n = 0; n < 8; n++) {
      await steps(page).getByRole("button").nth(n).click();
      await expect(stepTitle(page)).toBeVisible();
      await noSideScroll(page, `step ${n + 1}`);
    }
    await page.getByTestId("skip-6").click();
    const grounded = page.getByTestId("col-grounded");
    for (const tab of ["Slack", "Mobile"]) {
      await grounded.getByRole("tab", { name: tab }).click();
      const box = page.getByTestId(tab === "Slack" ? "slack-card" : "mobile-frame");
      await expect(box).toBeVisible();
      expect(await box.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
      const r = await box.boundingBox();
      expect(r!.x).toBeGreaterThanOrEqual(0);
      expect(r!.x + r!.width).toBeLessThanOrEqual(360);
      await noSideScroll(page, tab);
    }
  });
});
