import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

// The "Why this step?" tutorial opens by itself on every step; it has its own test, so the others skip it.
test.beforeEach(async ({ context }, info) => {
  if (!info.title.includes("tutorial")) await context.addInitScript(() => localStorage.setItem("ctx.tips", "off"));
});

async function guest(page: Page) {
  // No login page: the first visit starts a guest session and opens Step 1's first question.
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "What industry do you work in?" })).toBeVisible();
}

async function discover(page: Page, { save = true } = {}) {
  await page.goto("/steps/intent");
  await page.getByRole("button", { name: /Energy & Operations/ }).click();
  await expect(page.getByRole("heading", { name: "Which parts of the business do you work with?" })).toBeVisible();
  await page.getByRole("button", { name: /Drilling performance/ }).click();
  await page.getByRole("button", { name: "Continue →" }).click();
  await expect(page.getByRole("heading", { name: "What would you most like to know?" })).toBeVisible();
  await page.getByRole("button", { name: "How much downtime did each rig have last month?" }).click();
  await page.getByRole("button", { name: "Which wells are drilling right now?" }).click();
  await expect(page.getByText(/These hinge on what your team means by/)).toBeVisible();
  await page.getByRole("button", { name: "Continue →" }).click();
  const meaning = page.getByRole("heading", { name: "Same word, different meaning" });
  await expect(meaning).toBeVisible();
  await page.getByLabel(/Only unplanned breakdowns/).check();
  await page.getByRole("button", { name: "Continue →" }).click();
  const learned = page.getByRole("heading", { name: "Here's what we've learned" });
  await expect(meaning.or(learned)).toBeVisible();
  while (await meaning.isVisible()) {
    await page.getByLabel("It depends on the report").check();
    await page.getByRole("button", { name: "Continue →" }).click();
    await expect(meaning.or(learned)).toBeVisible();
  }
  await expect(learned).toBeVisible();
  await expect(page.getByText(/downtime = only unplanned breakdowns/i)).toBeVisible();
  if (!save) return;
  await page.getByRole("button", { name: "Looks good →" }).click();
  await expect(page.getByRole("heading", { name: "Next: your context database" })).toBeVisible();
}

test("guest walks through all eight steps", async ({ page }) => {
  await guest(page);

  // Step 1
  await discover(page);
  await page.getByRole("link", { name: "Continue to your context database →" }).click();

  // Step 2: the context database, drafted from the industry and Step 1
  await expect(page.getByRole("heading", { name: "Here's your context database." })).toBeVisible();
  await page.getByRole("button", { name: /Concepts & terminology/ }).click();
  await page.getByRole("button", { name: /^Downtime/ }).first().click();
  await expect(page.getByRole("heading", { name: "Downtime", level: 2 })).toBeVisible();

  // Step 3
  await page.goto("/steps/sources");
  await page.getByRole("button", { name: /Engineering shared drive/ }).click();
  await page.getByRole("list", { name: "Contents of Engineering shared drive" }).getByRole("button", { name: /NPT classification manual/ }).click();
  await expect(page.getByText("Downtime means unplanned breakdown time only", { exact: false })).toBeVisible();

  // Step 4: tag & extract
  await page.goto("/steps/context");
  await expect(page.getByRole("heading", { name: "Tag & extract information" })).toBeVisible();
  await page.getByRole("button", { name: "Extract", exact: true }).click();
  await expect(page.getByRole("heading", { name: "What extraction produced" })).toBeVisible({ timeout: 30_000 });
  await page.getByLabel("Search extracted information").fill("report day");
  await expect(page.getByRole("heading", { name: "Report day runs 06:00–06:00", level: 3 }).first()).toBeVisible();

  // Step 5: messiness, clustered, with root causes and gap decisions one at a time
  await page.goto("/steps/messiness");
  await expect(page.getByRole("heading", { name: "Messiness, health & readiness" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "How ready is the context database?" })).toBeVisible();
  await expect(page.getByRole("list", { name: "What the readiness score is made of" }).getByText("Your questions covered")).toBeVisible();
  await expect(page.getByRole("list", { name: "Summary" }).getByText("High-severity issues")).toBeVisible();
  await page.getByRole("button", { name: /^Identity & duplicates/ }).click();
  await expect(page.getByText(/duplicate another row except for report_id/)).toBeVisible();
  // Details are plain English; the SQL is one level deeper, for data engineers.
  await page.getByRole("button", { name: "Details" }).first().click();
  await expect(page.getByText("How we found it.").first()).toBeVisible();
  await expect(page.getByText(/SELECT /)).toBeHidden();
  await expect(page.getByText("Technical check (for data engineers)").first()).toBeVisible();
  await page.getByRole("button", { name: /^Units & scales/ }).click();
  await expect(page.getByText(/looks like metres vs feet/).first()).toBeInViewport();
  await page.getByRole("tab", { name: /^Root causes/ }).click();
  await expect(page.getByText(/tags? affected/).first()).toBeVisible();
  await page.getByRole("tab", { name: /^Resolve/ }).click();
  await page.getByLabel("Cluster").selectOption({ label: "Missing data" });
  await expect(page.getByText(/^1 of \d+ missing data issues$/)).toBeVisible();
  await expect(page.getByText("Wis recommends").first()).toBeVisible();
  await page.getByRole("button", { name: "Save my choice & next →" }).click();
  await expect(page.getByText(/✓ Saved:/)).toBeVisible();
  await expect(page.getByText(/^2 of \d+ missing data issues$/)).toBeVisible();
  await page.getByRole("button", { name: /Resolve with AI/ }).click();
  await expect(page.getByText(/✓ Wis resolved it:/)).toBeVisible();
  await expect(page.getByText(/^3 of \d+ missing data issues$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Save decision" })).toHaveCount(0);
  await page.getByRole("button", { name: "← Previous" }).click();
  await expect(page.getByText(/Chosen by Wis \(its recommendation\)/)).toBeVisible();
  await page.getByRole("tab", { name: /^All issues/ }).click();
  await page.getByLabel("Severity").selectOption("high");
  await expect(page.getByText(/^\d+ of \d+ issues$/)).toBeVisible();

  // Step 6: conflict -> abstain, then answer
  await page.goto("/steps/ask?tab=answer");
  await page.getByLabel("Question").fill("What is the cost per foot of wellbore W-001-MB?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText("Not enough context.")).toBeVisible();
  await page.getByRole("button", { name: /finance: exclude mobilisation/ }).click();
  await expect(page.getByText(/^Answer: /)).toBeVisible();

  await page.getByRole("button", { name: "What is each contractor's TRIR safety rate?" }).click();
  await expect(page.getByText("Not enough context.")).toBeVisible();

  // Step 5, health tab (the old Health check address lands on it): settle the conflict by branching
  await page.goto("/steps/health");
  await expect(page).toHaveURL(/\/steps\/messiness\?tab=health$/);
  await expect(page.getByRole("heading", { name: /^Conflicting definitions/ })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: /Branch by scope/ }).first().click();
  await expect(page.getByText("settled", { exact: true }).first()).toBeVisible({ timeout: 30_000 });

  await page.goto("/steps/ask?tab=retrieval");
  await page.getByRole("button", { name: "What were the total downtime hours by rig in Q2 2024?" }).click();
  await expect(page.getByText("Lit fragments")).toBeVisible();
  await expect(page.getByRole("cell", { name: /Downtime = unplanned breakdowns only/ }).first()).toBeVisible();

  // Step 7: a wrong answer with a hint becomes a learned rule
  await page.goto("/steps/learn?tab=feedback");
  await page.getByLabel("Question").fill("Which wellbores have not yet reached their planned total depth?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText(/Last answer/)).toBeVisible();
  await page.getByPlaceholder(/should be about/).fill("should be 8 rows");
  await page.getByRole("button", { name: "Wrong", exact: true }).click();
  await expect(page.getByText("matches hint").first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Approve & re-ask" }).click();
  await expect(page.getByText(/Approved “Learned/)).toBeVisible({ timeout: 30_000 });

  // Step 7: memory
  await page.goto("/steps/learn?tab=memory");
  await page.getByRole("button", { name: "Accuracy goes down" }).click();
  await expect(page.getByText(/Right: it goes down/)).toBeVisible();
  await page.getByRole("button", { name: "Run consolidation" }).click();
  await expect(page.getByText("Moved in the last consolidation")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("The ladder: accuracy after each step")).toBeVisible();
  await expect(page.getByText("Heatmap: which document fixed which question")).toBeVisible();
});

test("admin can invite and the invite creates an account", async ({ page, browser }) => {
  await page.goto("/login?admin=1");
  await page.getByLabel("Email").fill(process.env.ADMIN_EMAIL || "admin@example.com");
  await page.getByLabel("Password").fill(process.env.ADMIN_PASSWORD || "admin");
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await expect(page.getByRole("link", { name: "Admin" })).toBeVisible();
  await page.goto("/admin");
  await page.getByRole("button", { name: "Create invite" }).click();
  const shown = page.locator("p", { hasText: "Invite code:" }).locator("code");
  await expect(shown).toBeVisible();
  const code = (await shown.textContent())!.trim();

  const ctx = await browser.newContext();
  await ctx.addInitScript(() => localStorage.setItem("ctx.tips", "off"));
  const p2 = await ctx.newPage();
  await p2.goto("/login?admin=1");
  await p2.getByRole("tab", { name: "Use an invite" }).click();
  await p2.getByLabel("Invite code").fill(code);
  await p2.getByLabel("Your name").fill("Sam");
  await p2.getByLabel("Email").fill(`sam+${Date.now()}@example.com`);
  await p2.getByLabel("Password").fill("correct horse battery");
  await p2.getByRole("button", { name: "Create account" }).click();
  // A fresh account starts the journey at Step 1.
  await expect(p2.getByRole("heading", { name: "What industry do you work in?" })).toBeVisible();
  await ctx.close();
});

test("visitors go straight in, deep links included; /login is hidden", async ({ page }) => {
  await page.goto("/steps/messiness?tab=health");
  await expect(page).toHaveURL(/\/steps\/messiness\?tab=health$/);
  await expect(page.getByRole("heading", { name: "Messiness, health & readiness" })).toBeVisible();
  await page.goto("/login");
  await expect(page).toHaveURL(/\/(steps\/intent)?$/);
});

test("journey: steps unlock as you go, with one next action and checkmarks", async ({ page }) => {
  await guest(page);
  const nav = page.getByRole("navigation", { name: "Steps" });
  await expect(nav.getByRole("link", { name: /Context database/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: /Learning & memory/ })).toHaveCount(0);
  await expect(nav.getByText(/more steps unlock as you go/)).toBeVisible();
  await discover(page);
  await page.goto("/steps/sources");
  await page.getByRole("link", { name: /Next: Step 4/ }).click();
  await expect(page.getByRole("heading", { name: "Tag & extract information" })).toBeVisible();
  await expect(nav.getByText("(done)").first()).toBeAttached();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /memory for what business data means/i })).toBeVisible();
});

test("discovery works from the keyboard and Back keeps answers", async ({ page }) => {
  await guest(page);
  const energy = page.getByRole("button", { name: /Energy & Operations/ });
  await energy.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Which parts of the business do you work with?" })).toBeVisible();
  const area = page.getByRole("button", { name: /Well costs/ });
  await area.focus();
  await page.keyboard.press("Space");
  await expect(area).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "← Back" }).click();
  await expect(page.getByRole("heading", { name: "What industry do you work in?" })).toBeVisible();
  await energy.click();
  await expect(page.getByRole("button", { name: /Well costs/ })).toHaveAttribute("aria-pressed", "true");
});

test("another industry runs on its own data: NorthStar Lending", async ({ page }) => {
  await guest(page);
  await page.getByRole("button", { name: /Financial Services/ }).click();
  await page.getByRole("button", { name: /Pull-through & conversion/ }).click();
  await page.getByRole("button", { name: "Continue →" }).click();
  await page.getByRole("button", { name: "What is the pull-through rate by branch?" }).click();
  await page.getByRole("button", { name: "Continue →" }).click();
  const meaning = page.getByRole("heading", { name: "Same word, different meaning" });
  const learned = page.getByRole("heading", { name: "Here's what we've learned" });
  await expect(meaning.or(learned)).toBeVisible();
  while (await meaning.isVisible()) {
    const locks = page.getByLabel(/Over locked loans/);
    if (await locks.count()) await locks.check();
    else await page.getByLabel("It depends on the report").check();
    await page.getByRole("button", { name: "Continue →" }).click();
    await expect(meaning.or(learned)).toBeVisible();
  }
  await page.getByRole("button", { name: "Looks good →" }).click();
  await expect(page.getByText(/run on NorthStar Lending/)).toBeVisible();
  await page.getByRole("link", { name: "Continue to your context database →" }).click();
  await expect(page.getByText("NorthStar Lending · Draft, not approved yet")).toBeVisible();
  await page.goto("/steps/sources");
  await page.getByRole("button", { name: /Lock desk pricing feed/ }).click();
  await expect(page.getByText("postgres://northstar/rate_locks")).toBeVisible();
  await expect(page.getByText(/newest first by lock_date/)).toBeVisible();
  await expect(page.locator("aside").getByText("NorthStar Lending").first()).toBeVisible();

  await page.goto("/steps/ask?tab=answer");
  await page.getByLabel("Question").fill("What is the pull-through rate for Broker applications?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText(/^Answer: /)).toBeVisible();
});

test("each discovery screen starts at the top with focus on its heading", async ({ page }) => {
  await guest(page);
  await page.getByRole("button", { name: /Energy & Operations/ }).click();
  const areas = page.getByRole("heading", { name: "Which parts of the business do you work with?" });
  await expect(areas).toBeFocused();
  await page.getByRole("button", { name: /Drilling performance/ }).click();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.getByRole("button", { name: "Continue →" }).click();
  await expect(page.getByRole("heading", { name: "What would you most like to know?" })).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("something else: free text finds the closest world", async ({ page }) => {
  await guest(page);
  await page.getByRole("button", { name: /Something else/ }).click();
  await page.getByLabel("Tell us about your business").fill("We track loan pull-through and rate locks by branch");
  await page.getByRole("button", { name: "Find my world" }).click();
  await expect(page.getByRole("button", { name: /Pull-through & conversion/ })).toBeVisible();
});

test("predict before the ladder is revealed", async ({ page }) => {
  await guest(page);
  await page.goto("/steps/learn?tab=memory");
  await expect(page.getByText("Before you look")).toBeVisible();
  await expect(page.getByText("Heatmap: which document fixed which question")).toHaveCount(0);
  await page.getByRole("button", { name: "Accuracy goes up" }).click();
  await expect(page.getByText(/Not quite: it goes down/)).toBeVisible();
  await expect(page.getByText("Heatmap: which document fixed which question")).toBeVisible();
});

test.describe("phone width", () => {
  test.use({ viewport: { width: 375, height: 800 } });
  for (const path of ["/", "/steps/intent", "/steps/model", "/steps/model?view=collection&family=concept", "/steps/model?item=term.downtime", "/steps/sources", "/steps/messiness", "/steps/context", "/steps/messiness?tab=health", "/steps/ask", "/steps/learn", "/steps/launch"]) {
    test(`no horizontal page scroll on ${path}`, async ({ page }) => {
      await guest(page);
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    });
  }
  test("mobile menu shows journey progress", async ({ page }) => {
    await guest(page);
    await page.getByRole("button", { name: /Journey · \d+ done/ }).click();
    await expect(page.locator("#mobile-nav").getByRole("link", { name: /Context database/ })).toBeVisible();
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("step transitions are off", async ({ page }) => {
    await guest(page);
    const name = await page.locator(".animate-stage-in").first().evaluate((el) => getComputedStyle(el).animationName);
    expect(name).toBe("none");
  });
});

test("Continue and Feedback sit in the sticky top bar, in view without scrolling", async ({ page }) => {
  await guest(page);
  await page.getByRole("button", { name: /Energy & Operations/ }).click();
  await page.getByRole("button", { name: /Drilling performance/ }).click();
  const cont = page.getByRole("button", { name: "Continue →" });
  await page.mouse.wheel(0, 3000);
  await expect(cont).toBeInViewport();
  expect((await cont.boundingBox())!.y).toBeLessThan(120);
  await expect(page.getByRole("button", { name: "Feedback" })).toBeInViewport();
  await page.goto("/steps/sources");
  const next = page.getByRole("link", { name: /Next: Step 4/ });
  await page.mouse.wheel(0, 5000);
  await expect(next).toBeInViewport();
});

test("Wis refines the profile summary by chat (and is not on Sources)", async ({ page }) => {
  await guest(page);
  await expect(page.getByRole("button", { name: /Ask Wis/ })).toHaveCount(0);
  await discover(page, { save: false });
  const ask = page.getByRole("button", { name: /Ask Wis to refine it further/ });
  await ask.click();
  const chat = page.getByRole("dialog", { name: "Chat with Wis" });
  await expect(page.getByLabel("Message Wis")).toBeFocused();
  const log = chat.getByRole("log");
  await page.getByLabel("Message Wis").fill("Add question: Which rigs had the most stuck pipe last quarter?");
  await page.keyboard.press("Enter");
  await expect(log.getByText(/Wis, (encouraging|celebrating):/)).toBeAttached();
  await expect(page.getByRole("listitem").filter({ hasText: /^Which rigs had the most stuck pipe last quarter\?$/ })).toBeVisible();
  await page.getByLabel("Message Wis").fill("add role: Drilling superintendent");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("checkbox", { name: "Drilling superintendent" })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(chat).toBeHidden();
  await expect(ask).toBeFocused();
  await page.getByRole("button", { name: "Looks good →" }).click();
  await expect(page.getByRole("heading", { name: "Next: your context database" })).toBeVisible();
  await page.goto("/steps/sources");
  await expect(page.getByRole("button", { name: /Ask Wis/ })).toHaveCount(0);
});

test("Step 2 browses systems by connector: tables with rows and columns, live feeds, buckets and local uploads", async ({ page }) => {
  await guest(page);
  await page.goto("/steps/sources");
  await expect(page.getByRole("button", { name: /Rig DCS historian.*OPC UA.*Streaming live/ })).toBeVisible();
  await expect(page.getByText("coverage")).toHaveCount(0);

  await page.getByRole("button", { name: /WellView drilling reports/ }).click();
  await expect(page.locator("#system-panel")).toBeFocused();
  await expect(page.getByRole("heading", { name: "WellView drilling reports" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Columns" }).getByText("npt_hours")).toBeVisible();
  await expect(page.getByText(/2,882 rows · 9 columns/)).toBeVisible();

  await page.getByRole("button", { name: /Raw landing bucket/ }).click();
  await page.getByRole("button", { name: /jobs_export\.csv/ }).click();
  await expect(page.locator("code", { hasText: "s3://ridgeline-landing/finance/jobs_export.csv" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Columns" }).getByText("mobilisation_usd")).toBeVisible();

  await page.getByRole("button", { name: /^Files/ }).click();
  await page.getByLabel("Upload files").setInputFiles({ name: "handover.csv", mimeType: "text/csv", buffer: Buffer.from("rig,status\nR-01,stuck pipe\n") });
  await page.getByRole("button", { name: /handover\.csv/ }).click();
  await expect(page.getByRole("cell", { name: "stuck pipe" })).toBeVisible();
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("button", { name: /handover\.csv/ })).toHaveCount(0);
  // Every system has something in it, Files included.
  await page.getByRole("button", { name: /R-03 crew handover notes/ }).click();
  await expect(page.getByText(/Mud pump 2 liner leak/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove" })).toHaveCount(0);
  await page.getByRole("button", { name: /Board update Q3\.pptx/ }).click();
  await expect(page.getByText("PowerPoint deck · 3 slides")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Slide 2: Safety/ })).toBeVisible();
  await page.getByRole("button", { name: /NPT hours by rig\.png/ }).click();
  await expect(page.getByRole("img", { name: /NPT hours by rig/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Download" })).toHaveAttribute("href", /download=1/);

  await page.getByRole("button", { name: /Finance & Ops SharePoint/ }).click();
  await page.getByRole("button", { name: /Monthly job costs 2024\.xlsx/ }).click();
  await expect(page.getByText(/Excel workbook · 9 sheets/)).toBeVisible();
  await page.getByRole("tab", { name: "2024-03" }).click();
  await expect(page.getByRole("tab", { name: "2024-03" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: /INV-\d+ .*\.pdf/ }).first().click();
  await expect(page.getByText(/PDF · 1 page/)).toBeVisible();
  await expect(page.getByText(/Payment terms: net 45/)).toBeVisible();

  await page.getByRole("button", { name: /^Slack/ }).click();
  await page.getByRole("button", { name: /#rig-ops/ }).click();
  await expect(page.getByText(/R-07 is back on bottom/)).toBeVisible();
});

test("Step 2: six cards, profiles shaped by family, editing in place, the review deck and the model map", async ({ page }) => {
  await guest(page);
  await discover(page);
  await page.goto("/steps/model");
  await expect(page.getByRole("heading", { name: "Here's your context database." })).toBeVisible();
  await expect(page.getByText(/of 2 key questions covered/)).toBeVisible();
  const arch = page.getByRole("region", { name: "Three stores, and a memory that works like yours" });
  await expect(arch.getByText("Vector database", { exact: true })).toBeHidden();
  await arch.getByRole("button", { name: "Show" }).click();
  for (const text of ["Vector database", "Structured database", "Text & information vault", "Memory, like a brain"]) await expect(arch.getByText(text, { exact: true })).toBeVisible();
  await expect(arch.getByRole("img", { name: /Short-term memory holds \d+ items, long-term memory \d+/ })).toBeVisible();
  await arch.getByRole("button", { name: "Hide" }).click();
  await expect(arch.getByText("Vector database", { exact: true })).toBeHidden();
  for (const card of ["Concepts & terminology", "Documents & information", "Entities & identity", "Data & fields", "Rules & policies", "Metrics & calculations"]) {
    await page.getByRole("button", { name: new RegExp(`^${card}`) }).first().click();
    await expect(page.getByRole("heading", { name: card, level: 2 })).toBeVisible();
    await expect(page.getByText(/^\d+ items?$/)).toBeVisible();
    await page.getByRole("button", { name: /Model overview/ }).click();
  }

  // A concept reads like a glossary entry; meanings, usage, trust and history are one click away.
  await page.getByRole("button", { name: /^Concepts & terminology/ }).click();
  await page.getByRole("button", { name: /^Downtime/ }).first().click();
  await expect(page.getByRole("heading", { name: "Downtime", level: 2 })).toBeVisible();
  for (const text of ["Also called", "This, not that", "Meanings in play", "Only unplanned breakdowns", "Connections"]) await expect(page.getByText(text).first()).toBeVisible();
  for (const [more, text] of [["How the AI uses it", "Questions that need it"], ["Trust & freshness", "Only evidence that exists is shown"], ["Activity & origin", "Change history"]] as const) {
    await page.getByText(more, { exact: true }).click();
    await expect(page.getByText(text).first()).toBeVisible();
  }
  await page.getByRole("button", { name: /Edit$/ }).click();
  await page.getByLabel("Owner").fill("Drilling Engineer");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/✓ Updated "Downtime"/)).toBeVisible();
  await expect(page.getByText("Edited the profile").first()).toBeVisible();

  // Each family has its own shape.
  for (const [id, text] of [["doc.request_for_quotation", "Anatomy"], ["entity.wellbore", "Try an ID"], ["field.measured_depth_ft", "Column names it goes by"], ["rule.report_day", "The rule"], ["metric.cost_per_foot", "Built from"]] as const) {
    await page.goto(`/steps/model?item=${id}`);
    await expect(page.getByText(text).first()).toBeVisible();
  }
  await page.goto("/steps/model?item=doc.request_for_quotation");
  await page.getByRole("button", { name: /Commercial terms/ }).click();
  await expect(page.getByText(/day rates by operating mode/)).toBeVisible();

  // Review deck: keep a default, the confirmed count goes up, undo takes it back.
  await page.goto("/steps/model?view=deck&family=metric");
  await expect(page.getByText(/^0$/).first()).toBeVisible();
  await page.getByRole("button", { name: /Keep/ }).click();
  await expect(page.getByText(/1 reviewed this session/)).toBeVisible();
  await page.keyboard.press("k");
  await expect(page.getByText(/2 reviewed this session/)).toBeVisible();
  await page.getByRole("button", { name: /Undo last/ }).click();
  await expect(page.getByText(/1 reviewed this session/)).toBeVisible();

  // Model map: clusters, then a family, then an item's profile.
  await page.goto("/steps/model?view=relationships");
  await expect(page.getByRole("heading", { name: "Model map" })).toBeVisible();
  await page.getByRole("link", { name: /^Metrics & calculations, Metric/ }).click();
  await expect(page.getByRole("heading", { name: /Metrics & calculations: the most connected/ })).toBeVisible();
  await page.getByRole("button", { name: "List" }).click();
  await expect(page.getByRole("list", { name: /Graph of Metrics/ })).toBeVisible();
});

test("Step 2: Wis proposes, review blocks then approves, versions, import preview, soft gate and launch", async ({ page }) => {
  await guest(page);
  await discover(page);
  await page.goto("/steps/sources");
  await expect(page.getByText("Context database not approved yet.")).toBeVisible();

  await page.goto("/steps/model");
  await page.getByRole("button", { name: "Ask Wis" }).click();
  await page.getByLabel("Message Wis").fill("add a document class for well test reports");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("log").getByText(/Suggested changes for you to accept/)).toBeAttached();
  await page.getByRole("button", { name: "Close chat" }).click();
  const tray = page.getByRole("region", { name: /Suggested changes/ });
  await expect(tray.getByText('Added document class "Well test reports"')).toBeVisible();
  await tray.getByRole("button", { name: "Accept" }).click();
  await expect(tray).toBeHidden();

  await page.getByRole("button", { name: "Review model" }).click();
  await expect(page.getByRole("heading", { name: /Blocking \(1\)/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve model" })).toBeDisabled();
  await page.getByRole("region", { name: /Blocking/ }).getByRole("button", { name: "Open" }).first().click();
  await expect(page.getByRole("heading", { name: "Currently drilling", level: 2 })).toBeVisible();
  await page.getByRole("button", { name: "Use this meaning" }).first().click();
  await expect(page.getByText(/now means/)).toBeVisible();
  await page.goto("/steps/model?view=review");
  await expect(page.getByRole("heading", { name: /Warnings \(\d+\)/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Blocking/ })).toHaveCount(0);
  for (const box of await page.getByRole("checkbox", { name: /^Acknowledge:/ }).all()) await box.check();
  await page.getByLabel("Note for the record (optional)").fill("First approval");
  await page.getByRole("button", { name: "Approve model" }).click();
  await expect(page.getByText(/✓ Approved as version \d+/)).toBeVisible();
  await expect(page.getByRole("link", { name: /Continue to Step 3: Sources/ })).toBeVisible();

  await page.goto("/steps/model?view=versions");
  await expect(page.getByText("approved").first()).toBeVisible();
  await expect(page.getByText(/“First approval”/)).toBeVisible();

  const yaml = await (await page.request.get("/api/model?export=yaml")).text();
  expect(yaml).toContain("kind: context-model");
  await page.goto("/steps/model?view=io");
  await page.getByLabel("Choose a model file").setInputFiles({ name: "model.yaml", mimeType: "text/yaml", buffer: Buffer.from(yaml.replace("name: Daily drilling report\n", "name: Daily drilling report (DDR)\n")) });
  await page.getByRole("button", { name: "Preview changes" }).click();
  await expect(page.getByText(/Daily drilling report \(DDR\): .*name/)).toBeVisible();

  await page.goto("/steps/sources");
  await expect(page.getByText("Context database not approved yet.")).toHaveCount(0);
  await expect(page.getByText(/How your sources fill the context database/)).toBeVisible();

  await page.goto("/steps/launch");
  await page.getByRole("button", { name: "Mark ready to launch" }).click();
  await expect(page.getByText(/Ready since/)).toBeVisible();
});

test("Step 4: ten extraction KPIs and a knowledge graph you explore one step at a time", async ({ page }) => {
  await guest(page);
  await discover(page);
  await page.goto("/steps/context");
  await page.getByRole("button", { name: "Extract", exact: true }).click();
  const kpis = page.getByRole("region", { name: "What extraction produced" });
  await expect(kpis).toBeVisible({ timeout: 30_000 });
  for (const t of ["Documents processed", "Structured data extracted", "Knowledge fragments", "Entities identified", "Relationships established", "Source traceability", "Extraction validation", "Rules & metrics discovered", "Lean text efficiency", "Business question coverage"]) await expect(kpis.getByRole("heading", { name: t })).toBeVisible();

  // Extracted information sits in the context database's six areas; source and lean text on demand.
  const xi = page.getByRole("region", { name: "Extracted information" });
  await xi.getByRole("tab", { name: /^Metrics & calculations/ }).click();
  await expect(xi.getByRole("link", { name: /Cost per foot/ }).first()).toBeVisible();
  await xi.getByRole("button", { name: "Source & technical details" }).first().click();
  await expect(xi.getByText("Source passage").first()).toBeVisible();
  await expect(xi.getByText(/Compressed for the AI/).first()).toBeVisible();
  await xi.getByRole("button", { name: "Database rows" }).click();
  await xi.getByRole("tab", { name: /daily_reports/ }).click();
  await expect(xi.getByRole("link", { name: /R-\d{2} · Rig/ }).first()).toBeVisible();
  await xi.getByRole("tab", { name: /^wells / }).click();
  await expect(xi.getByText(/Each row is a/)).toBeVisible();
  await xi.getByRole("button", { name: "Document chunks" }).click();

  // KPI cards are compact; details open on demand.
  await kpis.getByRole("button", { name: "Details" }).first().click();
  await expect(kpis.getByRole("button", { name: "Hide details" })).toBeVisible();

  // Start screen: no graph yet, suggestions from the data.
  const kg = page.getByRole("region", { name: "Knowledge graph" });
  await expect(kg.getByText("Select an item to explore how it connects to other knowledge.")).toBeVisible();
  await expect(kg.getByText("Unresolved conflicts")).toBeVisible();

  // Search, select: the item is centred with its direct connections, labelled.
  await kg.getByLabel("Find a concept, rule, metric, or entity").fill("cost per foot (finance)");
  await kg.getByRole("option").first().click();
  await expect(kg.getByRole("heading", { level: 3, name: /Cost per foot \(Finance\)/ })).toBeVisible();
  await expect(kg.getByText(/^conflicts with \(\d+\)$/)).toBeVisible();
  const trail = kg.getByRole("navigation", { name: "Exploration trail" });
  await expect(trail.getByRole("button")).toHaveCount(1);

  // Follow a connection: the trail grows; Back returns.
  await kg.getByRole("button", { name: /^Explore / }).first().click();
  await expect(trail.getByRole("button")).toHaveCount(2);
  await kg.getByRole("button", { name: "← Back" }).click();
  await expect(trail.getByRole("button")).toHaveCount(1);

  // Expand and collapse a neighbour from the graph itself.
  const expandBadge = kg.getByRole("button", { name: /^Expand \d+ connections of / }).first();
  if (await expandBadge.count()) {
    const before = await kg.getByRole("button", { name: /\. Select$/ }).count();
    await expandBadge.click();
    await expect.poll(() => kg.getByRole("button", { name: /\. Select$/ }).count()).toBeGreaterThan(before);
    await kg.getByRole("button", { name: /^Collapse what was expanded from / }).last().click();
    await expect.poll(() => kg.getByRole("button", { name: /\. Select$/ }).count()).toBeLessThanOrEqual(before);
  }

  // Inspect a relationship: plain language, both sides, evidence.
  await kg.getByRole("button", { name: /^→ Cost per foot \(Ops\)/ }).first().click();
  await expect(kg.getByText("Relationship", { exact: true })).toBeVisible();

  // Filters refine the current view; list view has every relationship.
  await kg.getByText("Filters").click();
  await kg.getByLabel("Only conflicts").check();
  await kg.getByText("Filters").click();
  await kg.getByRole("button", { name: "list" }).click();
  await expect(kg.getByRole("table", { name: "Relationships" }).getByText("conflict").first()).toBeVisible();
  await kg.getByRole("button", { name: "Explore in graph" }).first().click();
  await expect(kg.getByText("Relationship", { exact: true })).toBeVisible();

  // Arriving from a specific fragment centres on it.
  const id = await page.evaluate(async () => (await (await fetch("/api/context")).json()).fragments.find((f: { title: string }) => /Report day/.test(f.title)).id as string);
  await page.goto(`/steps/context?fragment=${encodeURIComponent(id)}`);
  await expect(page.getByRole("navigation", { name: "Exploration trail" }).getByRole("button")).toHaveCount(1);

  // From the context database, an item's supporting passages lead back to Extraction, filtered to that item.
  await page.goto("/steps/model?item=metric.cost_per_foot");
  const sup = page.getByRole("region", { name: "Supported by" }).or(page.locator("section[aria-labelledby=sup-h]")).first();
  await expect(sup).toBeVisible();
  await sup.getByRole("link", { name: "See all in Extraction →" }).click();
  await expect(page.getByText(/Showing what supports/)).toBeVisible();
});

test("each step explains why it exists, compared with plain RAG and other context tools", async ({ page }) => {
  await guest(page);
  await page.goto("/steps/messiness");
  const nav = page.getByRole("navigation", { name: "Steps" });
  await nav.getByRole("button", { name: "Why Health & readiness?" }).click();
  const dlg = page.getByRole("dialog", { name: "Why Messiness, health & readiness?" });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByText("Traditional RAG:")).toBeVisible();
  await expect(dlg.getByText("Context Database:")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dlg).toBeHidden();
  await page.goto("/steps/context");
  await page.getByRole("button", { name: "Why this step?" }).click();
  await expect(page.getByRole("dialog", { name: "Why Tag & extract information?" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("the step tutorial opens by itself on every step until tips are turned off, and reopens from ⓘ", async ({ page }) => {
  await page.goto("/");
  // A new visitor starts on Step 1, and its tutorial comes up on its own.
  const one = page.getByRole("dialog", { name: "Why Discover what you need?" });
  await expect(one).toBeVisible();
  await expect(one.getByText("Start With You")).toBeVisible();
  await expect(one.getByRole("heading", { name: "Start with what matters to your business." })).toBeVisible();
  await expect(one.getByText("Traditional RAG:")).toBeVisible();
  await expect(one.getByText("Context Database:")).toBeVisible();
  await one.getByRole("button", { name: "Got it" }).click();
  await expect(one).toBeHidden();
  // Opening the step again shows it again.
  await page.reload();
  await expect(one).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto("/steps/model");
  const two = page.getByRole("dialog", { name: "Why Context database?" });
  await expect(two).toBeVisible();
  // Turning tips off stops the rest.
  await two.getByLabel("Don't show tips for other steps").check();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1000); // saved to the account shortly after
  await page.goto("/steps/sources");
  await expect(page.getByRole("heading", { name: "Connect sources & see what's inside" })).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // Always one click away.
  await page.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: "Why Sources?" }).click();
  await expect(page.getByRole("dialog", { name: "Why Connect sources?" })).toBeVisible();
});

test("the /demo walkthrough is public, fits one screen and plays like a video", async ({ browser }) => {
  // A brand-new visitor with no session stays on /demo.
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("/demo");
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.getByRole("heading", { name: /AI Context Database/ })).toBeVisible();
  await page.getByRole("button", { name: /Play walkthrough/ }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  // The title card, then the first scene's caption.
  await expect(page.getByRole("heading", { name: "AI needs context, not just content." })).toBeVisible();
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Next moment" }).click();
  // Narration is a subtitle on the screen itself, not a bar under it.
  const sub = page.getByText("Eight steps from raw data to trusted answers.");
  await expect(sub).toBeVisible();
  const [sb, ib] = [await sub.boundingBox(), await page.getByRole("img", { name: "Eight steps from raw data to trusted answers." }).boundingBox()];
  expect(sb!.y).toBeGreaterThan(ib!.y);
  expect(sb!.y + sb!.height).toBeLessThan(ib!.y + ib!.height);
  // The controls: paused time stands still, the seek bar jumps to where you click, Play moves time on.
  const bar = page.getByRole("slider", { name: "Seek" });
  const at = async () => Number(await bar.getAttribute("aria-valuenow"));
  const t0 = await at();
  await page.waitForTimeout(1200);
  expect(await at()).toBe(t0);
  const box = (await bar.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const max = Number(await bar.getAttribute("aria-valuemax"));
  expect(Math.abs((await at()) - max / 2)).toBeLessThanOrEqual(3);
  const mid = await at();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(at, { timeout: 5000 }).toBeGreaterThan(mid);
  await page.getByRole("button", { name: "Pause" }).click();
  // Chapters jump, and the address follows.
  await page.getByRole("navigation", { name: "Chapters" }).getByRole("button", { name: /Step 5/ }).click();
  await expect(page).toHaveURL(/#step-5$/);
  await expect(page.getByRole("heading", { name: "Find the traps before they mislead your AI." })).toBeVisible();
  await page.getByRole("button", { name: "Next moment" }).click();
  await expect(page.getByRole("img", { name: "One readiness score." })).toBeVisible();
  // No page scroll, on a laptop or a phone.
  for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await page.goto("/demo#step-6");
    await expect(page.getByRole("heading", { name: "Get answers grounded in your business context." })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth), `${size.width}×${size.height}`).toBe(true);
  }
  await ctx.close();
});

test("/procurement-demo is public: the app's steps on procurement data, then Step 6 with both flows side by side, sources, scores and honest gaps", async ({ browser }) => {
  // Reduced motion shows each moment's final state, so drafts are complete as soon as they start.
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto("/procurement-demo");
  await expect(page).toHaveURL(/\/procurement-demo$/);
  await expect(page.getByText("Same AI, same request. The only difference is company knowledge.").first()).toBeVisible();
  // Start: the app's eight steps, Steps 3 to 8 under the app's own names.
  await page.getByRole("button", { name: "Start Demo" }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  const steps = page.getByRole("navigation", { name: "Steps" });
  await expect(steps.getByRole("button")).toHaveCount(8);
  for (const name of ["Step 3 · Connect sources", "Step 4 · Tag & extract", "Step 5 · Messiness, health & readiness", "Step 6 · Retrieval & answer", "Step 7 · Learning & memory", "Step 8 · Review & launch"]) await expect(steps.getByRole("button", { name: new RegExp(`^${name}`) })).toBeVisible();
  const next = () => page.getByRole("button", { name: "Next moment" }).click();
  // Step 3, Sources: open a system and see the passage the rules live in.
  await steps.getByRole("button", { name: /Step 3/ }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  await next();
  await expect(page.getByText("contract-supplier-b-film.md")).toBeVisible();
  await next();
  await expect(page.locator("mark").first()).toContainText("BOPP resin index");
  // Step 4, Tag & extract: ten KPIs, each document with what was learned from it, the graph.
  await steps.getByRole("button", { name: /Step 4/ }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  await next();
  await next();
  await expect(page.getByText("Questions covered")).toBeVisible();
  await page.getByRole("tab", { name: /By document/ }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByText("Supplier D failed its Aug 2026 audit")).toBeVisible();
  await page.getByRole("button", { name: /Supplier Scorecards/ }).click();
  await expect(page.getByRole("dialog", { name: /Source: Supplier Scorecards/ }).locator("mark").first()).toContainText("Supplier D");
  await page.keyboard.press("Escape");
  // Step 5, Health & readiness: resolve an issue with AI and settle a conflicting value.
  await steps.getByRole("button", { name: /Step 5/ }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  await next();
  await next();
  await expect(page.getByText(/AI: use the contract price, Rs 182, and recover Rs 72,800/)).toBeVisible();
  await next();
  await expect(page.getByText(/Settled: the newest value wins/)).toBeVisible();

  // Step 6: the same RFQ request, drafted with and without company knowledge.
  await page.getByRole("button", { name: /Skip to Step 6/ }).click();
  await expect(page).toHaveURL(/#step-6$/);
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Next moment" }).click();
  await page.getByRole("button", { name: "Next moment" }).click();
  const generic = page.getByRole("region", { name: "Generic AI" });
  const grounded = page.getByRole("region", { name: "With company context" });
  await expect(generic.getByText("Payment: 30 days from invoice.")).toBeVisible();
  for (const tag of ["Used 60-day payment terms", "Excluded Supplier D, failed last audit", "Added sustainability clause", "Suggested 3 suppliers from past RFQ results"]) await expect(grounded.getByText(tag)).toBeVisible();
  await page.getByRole("button", { name: "Next moment" }).click();
  await page.getByRole("button", { name: "Next moment" }).click();
  await expect(generic.getByText("3/10")).toBeVisible();
  await expect(grounded.getByText("9/10")).toBeVisible();
  await expect(grounded.getByRole("list", { name: /Company checks/ }).getByRole("listitem")).toHaveCount(10);
  // A citation opens the passage it came from.
  await grounded.getByRole("button", { name: /Payment Policy/ }).first().click();
  await expect(page.getByRole("dialog", { name: /Source: Payment Terms Policy/ }).locator("mark").first()).toContainText("60 days");
  await page.keyboard.press("Escape");

  // Negotiation prep: targets from price history, and "I don't know" where the documents run out.
  await page.getByRole("tab", { name: /Negotiation prep/ }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Next moment" }).click();
  await expect(grounded.getByText(/Target Rs 178\/kg/)).toBeVisible();
  await expect(grounded.getByText(/I don't know if BOPP resin costs justify any increase/)).toBeVisible();
  await expect(generic.getByText(/5–10% price reduction/)).toBeVisible();

  // Examples and typed requests draft on the spot; an item with no history gets an honest gap.
  await page.getByRole("tab", { name: /RFx creation/ }).click();
  await page.getByRole("button", { name: "Glass jars (no history)" }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(grounded.getByText("No past pricing for this item. Add data or set a target manually.")).toBeVisible();
  await page.getByLabel("Request", { exact: true }).fill("Create an RFQ for 20 tonnes a month of BOPP film for the Nashik plant");
  await page.getByLabel("Request", { exact: true }).press("Enter");
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(grounded.getByRole("heading", { name: "RFQ: BOPP packaging film, 12-month supply" })).toBeVisible();
  await expect(grounded.getByText(/Leave out Supplier H/)).toBeVisible();

  // One screen, no sideways scroll, on a laptop or a phone.
  for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    // A fresh load of the deep link opens Step 6.
    await page.goto("/procurement-demo#step-6");
    await page.reload();
    await expect(page.getByRole("region", { name: "With company context" })).toBeVisible({ timeout: 15_000 });
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth), `${size.width}×${size.height}`).toBe(true);
  }
  await ctx.close();
});

test("visits are logged, and /admin/visitors lists them only with the key", async ({ browser }) => {
  const key = process.env.E2E_VISITS_KEY ?? "e2e-visits-key";
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const beacon = page.waitForResponse((r) => r.url().endsWith("/api/visit"));
  await page.goto("/demo");
  expect((await beacon).status()).toBe(204);
  // /admin leads here for anyone without an admin account; no session needed, nothing shown without the key.
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/visitors$/);
  await expect(page.getByLabel("Enter the key")).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  await page.getByLabel("Enter the key").fill("wrong");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByText("Wrong key.")).toBeVisible();
  await page.getByLabel("Enter the key").fill(key);
  await page.getByRole("button", { name: "Unlock" }).click();
  const table = page.getByRole("table", { name: "Visitors by IP" });
  await expect(table).toBeVisible();
  await expect(table.getByRole("row")).not.toHaveCount(0);
  await expect(page.getByRole("region", { name: "Latest visits" }).getByText("/demo").first()).toBeVisible();
  // Lock forgets the key on this browser.
  await page.getByRole("button", { name: "Lock" }).click();
  await expect(page.getByLabel("Enter the key")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Enter the key")).toBeVisible();
  await ctx.close();
});

test("the visitors page shows how long each page was looked at, the demo steps watched, and who is still there", async ({ browser }) => {
  const key = process.env.E2E_VISITS_KEY ?? "e2e-visits-key";
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const viewer = await ctx.newPage();
  // Watch the revenue demo: start it, then jump to Step 3.
  const opened = viewer.waitForResponse((r) => r.url().endsWith("/api/visit"));
  await viewer.goto("/revenue-gtm-demo");
  expect((await opened).status()).toBe(204);
  await viewer.getByRole("button", { name: "Start Demo" }).click();
  await viewer.waitForTimeout(1500);
  await viewer.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: /^Step 3 / }).click();
  await viewer.waitForTimeout(1500);
  // Leaving the page sends its last signal; the next page stays open, not started.
  await viewer.goto("/procurement-demo");
  await expect(viewer.getByRole("button", { name: "Start Demo" })).toBeVisible();
  const admin = await ctx.newPage();
  await admin.goto("/admin/visitors");
  await admin.getByLabel("Enter the key").fill(key);
  await admin.getByRole("button", { name: "Unlock" }).click();
  const demos = admin.getByRole("list", { name: "Demo views" });
  await expect(async () => {
    await admin.reload();
    const revenue = demos.getByRole("listitem").filter({ hasText: "Revenue demo" }).first();
    await expect(revenue).toContainText("Closed the tab or left", { timeout: 1000 });
    await expect(revenue).toContainText("Step 1 · Discover what you need", { timeout: 1000 });
    await expect(revenue).toContainText("Step 3 · Connect sources", { timeout: 1000 });
    await expect(revenue).toContainText(/Watched \d+s/, { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  const procurement = demos.getByRole("listitem").filter({ hasText: "Procurement demo" }).first();
  await expect(procurement).toContainText("On the page now");
  await expect(procurement).toContainText("Opened, not started");
  // One session for the tab, both pages in order.
  await expect(admin.getByRole("table", { name: "Sessions" }).getByRole("row").filter({ hasText: "/revenue-gtm-demo" }).filter({ hasText: "/procurement-demo" }).first()).toBeVisible();
  await ctx.close();
});

test("/show-ui-flaws is public and walks every page's flaws one at a time", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto("/show-ui-flaws");
  await expect(page).toHaveURL(/\/show-ui-flaws/);
  await expect(page.getByRole("heading", { name: "What a designer would flag, page by page" })).toBeVisible();
  await page.getByRole("button", { name: "Start →" }).click();
  // Each page opens with its quick tests, then flaw 1, then flaw 2 on the same page.
  await expect(page.getByRole("complementary", { name: "Quick tests" })).toContainText("Squint test");
  await page.getByRole("button", { name: "Next →" }).click();
  const card = page.getByRole("complementary", { name: "Flaw" });
  await expect(card).toContainText("Flaw 1 of 4");
  await expect(card).toContainText("What industry do you work in?");
  await page.keyboard.press("ArrowRight");
  await expect(card).toContainText("Flaw 2 of 4");
  await expect(page).toHaveURL(/#discover-industry-2$/);
  // Past the last flaw, the next page comes in.
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("complementary", { name: "Quick tests" })).toContainText("Which parts of the business do you work with?");
  // A link opens that flaw; the principle filter keeps only its flaws.
  const other = await ctx.newPage();
  await other.goto("/show-ui-flaws#launch-1");
  await expect(other.getByRole("complementary", { name: "Flaw" })).toContainText("Launch is far from the checklist");
  await other.getByLabel("Show only one principle").selectOption("fitts");
  await expect(other.getByRole("complementary", { name: "Flaw" })).toContainText("Breaks: Fitts's law");
  // Accessible, and one screen with no page scroll on a phone.
  await page.addScriptTag({ content: readFileSync(require.resolve("axe-core/axe.min.js"), "utf8") });
  const v = await page.evaluate(async () => (await (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: { id: string; impact: string }[] }> } }).axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } })).violations.filter((x) => x.impact === "serious" || x.impact === "critical").map((x) => x.id));
  expect(v).toEqual([]);
  await page.setViewportSize({ width: 360, height: 780 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true);
  await ctx.close();
});

test("old step addresses land on the merged steps' tabs", async ({ page }) => {
  await guest(page);
  for (const [from, to, tab] of [["/steps/answer", /\/steps\/ask\?tab=answer$/, "Answer & checks"], ["/steps/retrieval", /\/steps\/ask\?tab=retrieval$/, "Routing & retrieval"], ["/steps/learning", /\/steps\/learn\?tab=feedback$/, "Feedback & learning"], ["/steps/memory", /\/steps\/learn\?tab=memory$/, "Memory tiers & proof"]] as const) {
    await page.goto(from);
    await expect(page).toHaveURL(to);
    await expect(page.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
  }
});
