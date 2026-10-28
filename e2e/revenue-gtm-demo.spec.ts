import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/**
 * /revenue-gtm-demo plays like /procurement-demo. Reduced motion shows each moment's final state,
 * so a paused moment can be checked as soon as it is reached.
 */
test.use({ reducedMotion: "reduce" });

const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const steps = (page: Page) => page.getByRole("navigation", { name: "Steps" });
const next = (page: Page) => page.getByRole("button", { name: "Next moment" }).click();
const pause = (page: Page) => page.getByRole("button", { name: "Pause" }).click();
const generic = (page: Page) => page.getByRole("region", { name: "Generic AI" });
const grounded = (page: Page) => page.getByRole("region", { name: "Revenue Context Assistant" });
/** Open a step and stop on its first moment (after its title card). */
async function openStep(page: Page, n: number) {
  await steps(page).getByRole("button", { name: new RegExp(`^Step ${n} `) }).click();
  await pause(page);
  await next(page);
}

/** axe-core on the current screen: no serious or critical WCAG 2.1 A/AA problems. */
async function axe(page: Page, where: string) {
  await page.addScriptTag({ content: AXE });
  const v = await page.evaluate(async () => {
    const r = await (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: { id: string; impact: string; nodes: unknown[] }[] }> } }).axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
    return r.violations.filter((x) => x.impact === "serious" || x.impact === "critical").map((x) => `${x.id} (${x.nodes.length})`);
  });
  expect(v, where).toEqual([]);
}
const oneScreen = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth);

test("/revenue-gtm-demo is public and plays all eight steps, offline, with no network calls", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  // Block everything but the page and its static files; the visit beacon (and its "still here" signals) is the site's, not the demo's.
  const calls: string[] = [];
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    const own = u.origin === new URL(baseURL!).origin && (u.pathname === "/revenue-gtm-demo" || u.pathname.startsWith("/_next/") || u.pathname.startsWith("/images/") || u.pathname === "/favicon.ico");
    if (own) return route.continue();
    if (u.pathname !== "/api/visit" && u.pathname !== "/api/visit/ping") calls.push(u.href);
    return route.abort();
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/revenue-gtm-demo");
  await expect(page).toHaveURL(/\/revenue-gtm-demo$/);
  await expect(page.getByText("Same AI, same question. The only difference is revenue context.").first()).toBeVisible();
  await expect(page.getByTestId("pii-badge")).toHaveText(/PII removed: \d+/);
  // The app's eight steps, under the app's own names.
  await expect(steps(page).getByRole("button")).toHaveCount(8);
  for (const name of ["Step 1 · Discover what you need", "Step 2 · Context database", "Step 3 · Connect sources", "Step 4 · Tag & extract", "Step 5 · Messiness, health & readiness", "Step 6 · Retrieval & answer", "Step 7 · Learning & memory", "Step 8 · Review & launch"]) await expect(steps(page).getByRole("button", { name: new RegExp(`^${name}`) })).toBeVisible();

  // Start, pause, and step through every moment to the end card.
  await page.getByRole("button", { name: "Start Demo" }).click();
  await pause(page);
  await expect(page.getByText("Step 1 of 8").first()).toBeVisible();
  const seen = new Set<string>();
  for (let k = 0; k < 60 && !(await page.getByRole("button", { name: "↺ Replay" }).isVisible()); k++) {
    await next(page);
    const cap = await page.locator("[aria-live=polite] p").first().textContent({ timeout: 300 }).catch(() => null);
    if (cap) seen.add(cap.replace(/\s+/g, " ").trim());
  }
  await expect(page.getByRole("button", { name: "↺ Replay" })).toBeVisible();
  const said = [...seen].join(" | ");
  for (const c of ["Pick who is asking", "scrubbed first", "Click Extract", "find all 10 traps", "Both write it live", "Ten checks, computed: 2/10 against 10/10", "A polite no", "Now it is a rule", "100% after learning", "Ready to launch"]) expect(said).toContain(c);
  expect(errors).toEqual([]);
  expect(calls).toEqual([]);
  await ctx.close();
});

test("the steps show their work, like the app's own pages: areas, sources, extraction, traps, a rule learned, metrics", async ({ page }) => {
  await page.goto("/revenue-gtm-demo");
  // Step 2: six areas with what needs attention, the review deck, the model map, the review that approves.
  await openStep(page, 2);
  await expect(page.getByRole("list", { name: "Areas" }).getByRole("listitem")).toHaveCount(6);
  await expect(page.getByText("1 blocking")).toBeVisible();
  await next(page);
  await expect(page.getByText(/Kept: What Commit means/)).toBeVisible();
  await next(page);
  await expect(page.getByText("Most connected")).toBeVisible();
  await next(page);
  await expect(page.getByText(/Both meanings kept/)).toBeVisible();
  await expect(page.getByRole("button", { name: "✓ Approved as version 1" })).toBeVisible();
  // Step 3: nine systems, the call recorder opened, personal details already gone, the stale playbook flagged.
  await openStep(page, 3);
  await expect(page.locator("[data-cue^=sys-]")).toHaveCount(9);
  await next(page);
  await expect(page.getByRole("heading", { name: "Call recorder" })).toBeVisible();
  await expect(page.getByText(/procurement cannot sign anything before November 15/).first()).toBeVisible();
  await next(page);
  await expect(page.locator("[data-cue=pii]")).toHaveText("[phone] (removed before reading)");
  await expect(page.getByTestId("system-pii")).toHaveText(/PII removed: \d+/);
  await next(page);
  await expect(page.getByText("Stale: flagged")).toBeVisible();
  // Step 4: Extract, ten KPIs, fragments with their words, and the graph search that finds the duplicates.
  await openStep(page, 4);
  await expect(page.locator("[data-cue=extract]")).toHaveText(/fragments from 11 sources/);
  await next(page);
  await expect(page.getByRole("list", { name: "Extraction KPIs" }).getByRole("listitem")).toHaveCount(10);
  await next(page);
  await expect(page.locator("[data-cue=fact-close]")).toContainText("procurement cannot sign anything before November 15");
  await next(page);
  await expect(page.locator("[data-cue=graph-search]")).toContainText("Halcyon");
  await expect(page.getByRole("img", { name: /conflicts with Halcyon Online/ })).toBeVisible();
  // Step 5: all ten traps found and clustered; evidence; resolved with AI as readiness rises; ARR tested; last week.
  await openStep(page, 5);
  const traps = page.getByRole("list", { name: "Traps" }).getByRole("listitem");
  await expect(traps).toHaveCount(10);
  await expect(traps.filter({ hasText: "Found" })).toHaveCount(10);
  await expect(page.getByRole("list", { name: "Clusters" }).getByRole("listitem")).toHaveCount(6);
  const before = Number(await page.getByTestId("readiness-score").textContent());
  await next(page);
  await expect(page.getByText("Close date 2025-09-30.", { exact: true })).toBeVisible();
  await next(page);
  await expect(traps.filter({ hasText: "Resolved" })).toHaveCount(10);
  expect(Number(await page.getByTestId("readiness-score").textContent())).toBeGreaterThan(before);
  await next(page);
  await expect(page.getByRole("paragraph").filter({ hasText: /^\$270,000$/ })).toBeVisible();
  await expect(page.getByRole("paragraph").filter({ hasText: /^\$335,000$/ })).toBeVisible();
  await next(page);
  await expect(page.getByText("Changed the rep's number with no reason written down.")).toBeVisible();
  // Step 7: a thumbs-down and a hint, approved by the owner, raise accuracy.
  await openStep(page, 7);
  await expect(page.getByText(/I can't give one number yet/)).toBeVisible();
  await next(page);
  await expect(page.getByText(/Approved: saved to memory as R1/)).toBeVisible();
  await expect(page.getByText(/\$270,000 of new ARR this quarter/)).toBeVisible();
  await next(page);
  await expect(page.locator("[data-cue=accuracy]")).toContainText("100%");
  // Step 8: the metrics, computed.
  await openStep(page, 8);
  const m = page.getByTestId("metrics-panel");
  await expect(m).toContainText("Traps caught");
  await expect(m).toContainText("10/10");
  await expect(m).toContainText(/Illustrative:/);
  await expect(page.getByTestId("abstain-card")).toHaveCount(3);
});

test("Skip to Step 6: both answers, sources, computed checks, surfaces, the rep view and a polite refusal", async ({ page }) => {
  await page.goto("/revenue-gtm-demo");
  await page.getByRole("button", { name: /Skip to Step 6/ }).first().click();
  await expect(page).toHaveURL(/#step-6$/);
  await pause(page);
  await next(page); // the request
  await next(page); // both write it
  await expect(generic(page).getByText("Commit is 1,297,000 across 4 deals.")).toBeVisible();
  await expect(grounded(page).getByText("Commit the evidence supports: $350,800. The CRM rollup says 1,297,000.")).toBeVisible();
  // Every grounded line carries its sources; the cited one opens.
  await next(page);
  await expect(grounded(page).locator("details[open]").first()).toContainText("CALL-01@00:04:45");
  // The ten checks, computed.
  await next(page);
  await expect(page.getByTestId("score-generic")).toHaveText(/^[0-3]\/10$/);
  await expect(page.getByTestId("score-grounded")).toHaveText(/^(9|10)\/10$/);
  await page.getByTestId("score-grounded").click();
  await expect(grounded(page).getByText("Every line has a citation")).toBeVisible();
  // "I don't know", with the owner.
  await next(page);
  await expect(grounded(page).getByText(/I don't know if Bluefin Payments will renew/)).toBeVisible();
  // Slack, then voice, keep the facts and the "I'm not sure".
  await next(page);
  await expect(page.getByTestId("slack-card")).toContainText("I don't know");
  await next(page);
  await expect(page.getByTestId("surface-voice")).toContainText("I'm not sure");
  // A rep sees only their own deals, and is refused another rep's deal.
  await next(page);
  await expect(grounded(page)).toContainText(/about other reps' deals hidden for Rep/);
  await next(page);
  await expect(grounded(page).getByText("Sorry, I can't share deals for Meridian Health Partners with you. They belong to Cam Costa.")).toBeVisible();
});

test("paused, it's yours: pick a skill, a surface, a role or a question", async ({ page }) => {
  await page.goto("/revenue-gtm-demo#step-6");
  await pause(page);
  await next(page);
  for (const s of ["Deal risk brief", "Renewal brief", "QBR summary", "Forecast call prep"]) {
    await page.getByRole("radio", { name: new RegExp(s) }).click();
    await pause(page);
    for (let k = 0; k < 3; k++) await next(page); // past the citation and the checks
    await expect(page.getByTestId("score-generic"), s).toHaveText(/^[0-3]\/10$/);
    await expect(page.getByTestId("score-grounded"), s).toHaveText(/^(9|10)\/10$/);
  }
  // Every surface tab, by hand.
  for (const [tab, id] of [["Slack", "surface-slack"], ["Email", "surface-email"], ["Mobile", "surface-mobile"], ["Voice", "surface-voice"]]) {
    await grounded(page).getByRole("tab", { name: tab }).click();
    await expect(page.getByTestId(id)).toBeVisible();
  }
  await expect(page.getByTestId("surface-voice")).toContainText(/about \d+ seconds/);
  // Finance sees discount detail; a manager does not.
  await grounded(page).getByRole("tab", { name: "Web" }).click();
  await page.getByRole("radio", { name: "Finance" }).click();
  await expect(grounded(page)).toContainText("Only 15% is approved");
  await page.getByRole("radio", { name: "Manager" }).click();
  await expect(grounded(page)).not.toContainText("Only 15% is approved");
  // A question from the persona's set is graded; a typed one is answered too.
  await page.getByRole("button", { name: "Which Commit deals are at risk?" }).click();
  await expect(grounded(page).getByTestId("grade")).toHaveText("Matches the expected answer");
  await expect(generic(page).getByTestId("grade")).toHaveText("Wrong against the expected answer");
  await page.getByLabel("Ask your own question").fill("Do we have 3x coverage?");
  await page.getByLabel("Ask your own question").press("Enter");
  await expect(grounded(page).getByText(/No\. Q4 2025 coverage is 1\.36x, not 3x\./)).toBeVisible();
  await page.getByRole("button", { name: "Will Bluefin renew?" }).click();
  await expect(grounded(page)).toContainText("I don't know");
});

test("keyboard: start, pause, step through, and open Why this step", async ({ page }) => {
  await page.goto("/revenue-gtm-demo");
  await page.getByRole("button", { name: "Start Demo" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await page.locator("body").press("Space");
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  await page.locator("body").press("ArrowRight");
  await expect(page.getByText("Step 1 of 8").first()).toBeVisible();
  const why = page.getByRole("button", { name: "Why this step?" });
  await why.focus();
  await page.keyboard.press("Enter");
  const dlg = page.getByRole("dialog");
  await expect(dlg).toContainText("In Keyline's forecast week");
  await expect(dlg).toContainText("Plain RAG:");
  await page.keyboard.press("Escape");
  await expect(dlg).toBeHidden();
  await page.getByRole("slider", { name: "Seek" }).focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("button", { name: "↺ Replay" })).toBeVisible();
});

test("every moment of every step passes axe (WCAG 2.1 AA, no serious issues)", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/revenue-gtm-demo");
  await axe(page, "cover");
  const moments = [3, 4, 4, 4, 5, 9, 3, 2];
  for (let n = 1; n <= 8; n++) {
    await openStep(page, n);
    for (let k = 1; k <= moments[n - 1]; k++) {
      if (k > 1) await next(page);
      await axe(page, `step ${n}, moment ${k}`);
    }
  }
});

for (const size of [{ width: 360, height: 780 }, { width: 1440, height: 900 }]) {
  test(`one screen at ${size.width}px: no page scroll, and the Slack and mobile previews fit`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/revenue-gtm-demo");
    expect(await oneScreen(page), "cover").toBe(true);
    for (let n = 1; n <= 8; n++) {
      await openStep(page, n);
      expect(await oneScreen(page), `step ${n}`).toBe(true);
    }
    await openStep(page, 6);
    await next(page); // both answers written: the surface tabs appear
    for (const [tab, id] of [["Slack", "slack-card"], ["Mobile", "mobile-frame"]]) {
      await grounded(page).getByRole("tab", { name: tab }).click();
      const box = page.getByTestId(id);
      await expect(box).toBeVisible();
      expect(await box.evaluate((el) => el.scrollWidth - el.clientWidth), tab).toBeLessThanOrEqual(0);
      const r = (await box.boundingBox())!;
      expect(r.x, tab).toBeGreaterThanOrEqual(0);
      expect(r.x + r.width, tab).toBeLessThanOrEqual(size.width);
      expect(await oneScreen(page), tab).toBe(true);
    }
  });
}
