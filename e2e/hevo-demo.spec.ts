import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/** /hevo-demo plays on the shared demo player. Reduced motion shows each moment's final state. */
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
const MOMENTS = [5, 1, 3, 3, 5, 7, 3, 3];

test("/hevo-demo is public, synthetic, and plays all 8 steps offline", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const calls: string[] = [];
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    const own = u.origin === new URL(baseURL!).origin && (u.pathname === "/hevo-demo" || u.pathname.startsWith("/_next/") || u.pathname.startsWith("/images/") || u.pathname === "/favicon.ico");
    if (own) return route.continue();
    if (u.pathname !== "/api/visit" && u.pathname !== "/api/visit/ping") calls.push(u.href);
    return route.abort();
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/hevo-demo");
  await expect(page).toHaveTitle("From Pipes to Context");
  await expect(page.getByText("A prototype idea for Hevo's Context Graph, built on synthetic data").first()).toBeVisible();
  for (let n = 1; n <= 8; n++) {
    await openStep(page, n);
    await expect(page.getByText(`Step ${n} of 8`).first()).toBeVisible();
    await expect(page.getByText("Synthetic data only").first()).toBeVisible();
    for (let k = 1; k < MOMENTS[n - 1]; k++) await next(page);
    await expect(page.getByText("What does Hevo uniquely add here?")).toBeVisible();
  }
  await expect(page.locator("body")).not.toContainText(/[–—]/);
  expect(errors).toEqual([]);
  expect(calls).toEqual([]);
  await ctx.close();
});

test("the steps show their work: discovery gaps, identity, tags, health, proactive messages, learning, golden set", async ({ page }) => {
  await page.goto("/hevo-demo");
  // Step 1: 12 roles; the gaps discovery finds.
  await openStep(page, 1);
  await expect(page.getByRole("region", { name: "Roles" }).locator("tbody tr")).toHaveCount(12);
  await page.getByRole("tab", { name: /Gaps found/ }).click();
  await expect(page.getByText("No one owns payment failures")).toBeVisible();
  await expect(page.getByText("ARR has 2 different definitions")).toBeVisible();
  // Step 2: nine connectors.
  await openStep(page, 2);
  await expect(page.getByRole("list", { name: "Connectors" }).locator(":scope > li")).toHaveCount(9);
  // Step 3: Acme linked across four systems.
  await openStep(page, 3);
  await next(page);
  await expect(page.getByText(/^cus_/).first()).toBeVisible();
  await expect(page.getByText("A catalog knows what a table means. This knows what just happened to Acme.")).toBeVisible();
  // Step 4: the Rep's correction.
  await openStep(page, 4);
  await next(page); await next(page);
  await expect(page.getByRole("button", { name: /Marked by Rohan: not a competitor mention/ })).toBeVisible();
  // Step 5: revenue not ready, blast radius, the one-table fix.
  await openStep(page, 5);
  await next(page);
  await expect(page.getByText("6 hours stale").first()).toBeVisible();
  await next(page); await next(page);
  await expect(page.getByText("1,104,220 events").first()).toBeVisible();
  // Step 6: proactive intelligence. Nex says it first; the CFO's digest is held for verified revenue; follow-ups still work.
  await openStep(page, 6);
  const msg = page.getByRole("region", { name: "Message" });
  await expect(steps(page).getByRole("button", { name: /^Step 6 .*Proactive intelligence/ })).toBeVisible();
  await expect(page.getByText("Proactive intelligence").first()).toBeVisible();
  await expect(msg).toContainText("Nex says");
  await expect(page.locator("body")).not.toContainText(/nobody asked/i);
  await expect(msg).toContainText("Call Acme Corp first");
  await page.getByRole("tab", { name: /Sales Manager/ }).click();
  await expect(msg).toContainText("7 of 12 India renewals");
  await page.getByRole("tab", { name: /CFO/ }).click();
  await expect(msg).toContainText("Held 08:00 → 08:45 until revenue was verified");
  await expect(msg).toContainText("Revenue number verified after re-sync at 08:40.");
  await page.getByRole("button", { name: /Can I send the revenue number to the board/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Yes." })).toBeVisible();
  await page.getByRole("tab", { name: /Data Engineer/ }).click();
  await expect(msg).toContainText("02:30");
  await expect(msg).toContainText("Re-sync only subscriptions");
  await page.getByRole("tab", { name: /Marketing/ }).click();
  await expect(msg).toContainText("India ads are paying for a broken checkout");
  await page.getByRole("tab", { name: /Procurement/ }).click();
  await expect(msg).toContainText("Data pipeline plan: on track");
  await page.getByRole("tab", { name: /AI agent/ }).click();
  await expect(page.getByLabel("MCP subscribe call")).toContainText("context.subscribe");
  await expect(page.getByLabel("MCP tool call")).toContainText("context.ask");
  // Step 7 and 8: the outcome is tracked; the golden set gives counts.
  await openStep(page, 7);
  await next(page);
  await expect(page.getByText(/Back to normal by Tuesday/)).toBeVisible();
  await openStep(page, 8);
  await expect(page.getByText("20 pass", { exact: true })).toBeVisible();
  await expect(page.getByText("2 not covered yet", { exact: true })).toBeVisible();
});

test("every moment of every step passes axe (WCAG 2.1 AA, no serious issues)", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/hevo-demo");
  await axe(page, "cover");
  for (let n = 1; n <= 8; n++) {
    await openStep(page, n);
    for (let k = 1; k <= MOMENTS[n - 1]; k++) { if (k > 1) await next(page); await axe(page, `step ${n}, moment ${k}`); }
  }
});

for (const size of [{ width: 360, height: 780 }, { width: 1440, height: 900 }]) {
  test(`one screen at ${size.width}px: no page scroll on any step`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/hevo-demo");
    for (let n = 1; n <= 8; n++) {
      await openStep(page, n);
      expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth), `step ${n}`).toBe(true);
    }
  });
}

for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 800 }, { width: 1366, height: 768 }, { width: 1280, height: 720 }]) {
  test(`nothing to scroll inside the video at ${size.width}x${size.height}: every moment fits the stage`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize(size);
    await page.goto("/hevo-demo");
    for (let n = 1; n <= 8; n++) {
      await openStep(page, n);
      for (let k = 1; k <= MOMENTS[n - 1]; k++) {
        if (k > 1) await next(page);
        const over = await page.evaluate(() => {
          const s = document.querySelector<HTMLElement>("div.overflow-y-auto.overscroll-contain.absolute")!;
          const box = s.firstElementChild as HTMLElement, bottom = box.getBoundingClientRect().bottom;
          const root = box.firstElementChild as HTMLElement;
          let cut = 0;
          const walk = (el: Element) => { for (const c of Array.from(el.children)) {
            const st = getComputedStyle(c), r = c.getBoundingClientRect();
            if (r.height > 0 && st.visibility !== "hidden" && st.opacity !== "0") cut = Math.max(cut, r.bottom - bottom);
            if (!/(auto|scroll|hidden|clip)/.test(st.overflowY)) walk(c);
          } };
          walk(root);
          // Sections that clip must not be hiding anything either.
          const clipped = Array.from(root.querySelectorAll("section")).filter((x) => /(hidden|clip)/.test(getComputedStyle(x).overflowY) && x.scrollHeight > x.clientHeight + 2).length;
          return { stage: Math.max(s.scrollHeight - s.clientHeight, root.scrollHeight - root.clientHeight), cut: Math.round(cut), clipped };
        });
        expect(over, `step ${n}, moment ${k}`).toEqual({ stage: 0, cut: 0, clipped: 0 });
      }
    }
  });
}
