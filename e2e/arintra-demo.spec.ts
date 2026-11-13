import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/** /arintra-demo plays on the shared demo player. Reduced motion shows each moment's final state. */
test.use({ reducedMotion: "reduce" });

const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const steps = (page: Page) => page.getByRole("navigation", { name: "Steps" });
const next = (page: Page) => page.getByRole("button", { name: "Next moment" }).click();
async function openStep(page: Page, n: number) {
  await steps(page).getByRole("button", { name: new RegExp(`^Step ${n} `) }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  await next(page);
}
async function axe(page: Page, where: string) {
  await page.addScriptTag({ content: AXE });
  const v = await page.evaluate(async () => {
    const r = await (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: { id: string; impact: string; nodes: unknown[] }[] }> } }).axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
    return r.violations.filter((x) => x.impact === "serious" || x.impact === "critical").map((x) => `${x.id} (${x.nodes.length})`);
  });
  expect(v, where).toEqual([]);
}
const MOMENTS = [3, 5, 5, 4, 4, 3, 6, 2];
const openIntro = async (page: Page) => { await steps(page).getByRole("button", { name: /^Intro / }).click(); await page.getByRole("button", { name: "Pause" }).click(); await next(page); };

test("/arintra-demo is public, synthetic, and plays all 8 steps offline", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const calls: string[] = [];
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    const own = u.origin === new URL(baseURL!).origin && (u.pathname === "/arintra-demo" || u.pathname.startsWith("/_next/") || u.pathname.startsWith("/images/") || u.pathname === "/favicon.ico");
    if (own) return route.continue();
    if (u.pathname !== "/api/visit" && u.pathname !== "/api/visit/ping") calls.push(u.href);
    return route.abort();
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/arintra-demo");
  await expect(page).toHaveTitle(/Context-Aware Medical Coding: How a Hospital's Own Knowledge Makes AI Coding Safe and Accurate/);
  await expect(page.getByText("A concept demo by Abhishek Annamraju. All data is synthetic.").first()).toBeVisible();
  for (let n = 1; n <= 8; n++) {
    await openStep(page, n);
    await expect(page.getByText(`Step ${n} of 8`).first()).toBeVisible();
    await expect(page.getByText("Synthetic data only").first()).toBeVisible();
    for (let k = 1; k < MOMENTS[n - 1]; k++) await next(page);
  }
  await expect(page.getByRole("list", { name: "Demo counts" })).toContainText("identifiers removed");
  await expect(page.locator("body")).not.toContainText(/\d+\s*%/);
  expect(errors).toEqual([]);
  expect(calls).toEqual([]);
  await ctx.close();
});

test("the intro compares the AI coder without and with context, and links to every step", async ({ page }) => {
  await page.goto("/arintra-demo");
  await expect(steps(page).getByRole("button").first()).toHaveAccessibleName(/^Intro · /);
  await page.getByRole("button", { name: "Start Demo" }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  await next(page);
  await expect(page.getByText("Before we start").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "AI coder without context" })).toContainText("denial risks");
  await expect(page.getByRole("region", { name: "AI coder with context" })).toContainText("Context layer");
  const how = page.getByRole("region", { name: "How it's done" });
  await expect(how.getByRole("button")).toHaveCount(7);
  await how.getByRole("button", { name: /Gate by confidence/ }).click();
  await expect(page.getByText("Step 6 of 8").first()).toBeVisible({ timeout: 15_000 });
  await openIntro(page);
  await axe(page, "intro 1"); await next(page); await axe(page, "intro 2"); await next(page); await axe(page, "intro 3");
  for (const size of [{ width: 360, height: 780 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(size);
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth), `${size.width}`).toBe(true);
  }
});

test("the steps show their work: PHI removed, rules approved, versions, audit trail, gate, feedback", async ({ page }) => {
  await page.goto("/arintra-demo");
  await openStep(page, 1);
  await expect(page.getByRole("list", { name: "Sources" }).locator(":scope > li")).toHaveCount(5);
  // Step 2: identifiers marked, then tokens; the residual check catches the relative's name.
  await openStep(page, 2);
  await expect(page.getByLabel("Raw note with identifiers marked")).toContainText("Ravi Kumar");
  await next(page);
  await expect(page.getByLabel("De-identified note")).toContainText("[MRN]");
  await expect(page.getByLabel("De-identified note")).not.toContainText("LRH-00482913");
  await next(page); await next(page);
  await expect(page.getByText(/caught .per wife/i)).toBeVisible();
  await next(page);
  await expect(page.getByLabel("De-identified note")).not.toContainText("Anita");
  await expect(page.getByText("Based on the HIPAA Safe Harbor list of 18 identifiers.", { exact: false })).toBeVisible();
  // Step 3: the conflict is settled by priority, and 9 cards go live.
  await openStep(page, 3);
  await next(page); await next(page);
  await expect(page.getByText("✓ Confirmed by the coding lead")).toBeVisible();
  await next(page); await next(page);
  await expect(page.getByRole("list", { name: "Knowledge cards" }).getByRole("listitem")).toHaveCount(9);
  // Step 4: every update is labelled simulated; versions by date of service.
  await openStep(page, 4);
  await expect(page.getByText("Simulated update for demo")).toBeVisible();
  await page.getByRole("tab", { name: /Update B/ }).click();
  await expect(page.getByText(/1 Dec 2026/).first()).toBeVisible();
  // Step 5: generic denial risks; the context side's -25 shows its sentence, cards and evidence.
  await openStep(page, 5);
  await expect(page.getByRole("region", { name: "Generic AI" }).getByText(/Denial risk/).first()).toBeVisible();
  await page.getByRole("region", { name: "AI with context" }).getByRole("button", { name: /-25/ }).click();
  const audit = page.getByRole("region", { name: "Audit trail" });
  await expect(audit.locator("mark")).toContainText("separate problem from the lesion");
  await expect(audit).toContainText("Summit: -25 needs separate work");
  await expect(audit).toContainText("CLM-24102");
  await expect(audit).toContainText("The same audit trail can be reused as evidence in denial appeals.");
  await page.getByRole("region", { name: "AI with context" }).getByRole("button", { name: /Query/ }).click();
  await expect(audit).toContainText("does not guess");
  // Step 6: the slider moves charts between auto-send and coder.
  await openStep(page, 6);
  const slider = page.getByLabel(/Confidence threshold/);
  await slider.fill("0.5");
  const low = await page.getByRole("list").filter({ hasText: "Auto-send to billing" }).locator("li").filter({ hasText: "Auto-send to billing" }).count();
  await slider.fill("0.95");
  const high = await page.getByRole("list").filter({ hasText: "Auto-send to billing" }).locator("li").filter({ hasText: "Auto-send to billing" }).count();
  expect(low).toBeGreaterThan(high);
  // Step 7: guardrails, and the replay codes heart failure after the doctor's answer.
  await openStep(page, 7);
  for (let k = 1; k < 5; k++) await next(page);
  await expect(page.getByText(/Held: 1 of 3 signals/)).toBeVisible();
  await expect(page.getByText(/Blocked: conflicts with/)).toBeVisible();
  await expect(page.getByText(/Flagged for compliance review/)).toBeVisible();
  await next(page);
  await expect(page.getByText("I50.32")).toBeVisible();
});

test("every moment of every step passes axe (WCAG 2.1 AA, no serious issues)", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/arintra-demo");
  await axe(page, "cover");
  for (let n = 1; n <= 8; n++) {
    await openStep(page, n);
    for (let k = 1; k <= MOMENTS[n - 1]; k++) { if (k > 1) await next(page); await axe(page, `step ${n}, moment ${k}`); }
  }
});

for (const size of [{ width: 360, height: 780 }, { width: 1440, height: 900 }]) {
  test(`one screen at ${size.width}px: no page scroll on any step`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/arintra-demo");
    for (let n = 1; n <= 8; n++) {
      await openStep(page, n);
      expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth), `step ${n}`).toBe(true);
    }
  });
}

for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 800 }, { width: 1366, height: 768 }]) {
  test(`nothing to scroll inside the video at ${size.width}x${size.height}: every moment fits the stage`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize(size);
    await page.goto("/arintra-demo");
    const all = [[0, 3], ...MOMENTS.map((k, i) => [i + 1, k])];
    for (const [n, count] of all) {
      if (n === 0) await openIntro(page); else await openStep(page, n);
      for (let k = 1; k <= count; k++) {
        if (k > 1) await next(page);
        // The stage never scrolls, and nothing pokes out below it (it would be cut off).
        const over = await page.evaluate(() => {
          const s = document.querySelector<HTMLElement>("div.overflow-y-auto.overscroll-contain.absolute")!;
          const box = s.firstElementChild as HTMLElement, bottom = box.getBoundingClientRect().bottom;
          let cut = 0;
          const walk = (el: Element) => { for (const c of Array.from(el.children)) {
            const st = getComputedStyle(c), r = c.getBoundingClientRect();
            if (r.height > 0 && st.visibility !== "hidden" && st.opacity !== "0") cut = Math.max(cut, r.bottom - bottom);
            if (!/(auto|scroll|hidden|clip)/.test(st.overflowY)) walk(c);
          } };
          const root = box.firstElementChild as HTMLElement;
          walk(root);
          // The step itself only scrolls as a fallback on short windows; at these sizes it must not.
          return { stage: Math.max(s.scrollHeight - s.clientHeight, root.scrollHeight - root.clientHeight), cut: Math.round(cut) };
        });
        expect(over, `step ${n}, moment ${k}`).toEqual({ stage: 0, cut: 0 });
      }
    }
  });
}
