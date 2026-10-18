import { expect, test, type Page } from "@playwright/test";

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
  await expect(page.getByRole("heading", { name: "Now let's explore your data" })).toBeVisible();
}

test("guest walks through all nine steps", async ({ page }) => {
  await guest(page);

  // Step 1
  await discover(page);
  await page.getByRole("link", { name: "Continue to data sources →" }).click();
  await expect(page.getByRole("heading", { name: /Connect sources/ })).toBeVisible();

  // Step 2
  await page.goto("/steps/sources");
  await page.getByRole("button", { name: /Engineering shared drive/ }).click();
  await page.getByRole("list", { name: "Contents of Engineering shared drive" }).getByRole("button", { name: /NPT classification manual/ }).click();
  await expect(page.getByText("Downtime means unplanned breakdown time only", { exact: false })).toBeVisible();

  // Step 3
  await page.goto("/steps/messiness");
  await expect(page.getByText(/duplicate another row except for report_id/)).toBeVisible();
  await expect(page.getByText(/looks like metres vs feet/)).toBeVisible();

  // Step 4
  await page.goto("/steps/context");
  await page.getByRole("button", { name: "Extract", exact: true }).click();
  await expect(page.getByText("Tokens saved by lean text")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: /^Show all \d+ fragments$/ }).click();
  await expect(page.getByRole("button", { name: "Report day runs 06:00–06:00 →" }).first()).toBeVisible();

  // Step 6 + 7: conflict -> abstain, then answer
  await page.goto("/steps/answer");
  await page.getByLabel("Question").fill("What is the cost per foot of wellbore W-001-MB?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText("Not enough context.")).toBeVisible();
  await page.getByRole("button", { name: /finance: exclude mobilisation/ }).click();
  await expect(page.getByText(/^Answer: /)).toBeVisible();

  await page.getByRole("button", { name: "What is each contractor's TRIR safety rate?" }).click();
  await expect(page.getByText("Not enough context.")).toBeVisible();

  // Step 5: resolve the conflict by branching
  await page.goto("/steps/health");
  await expect(page.getByText("Health score")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: /Branch by scope/ }).first().click();
  await expect(page.getByText(/^Resolved: /).first()).toBeVisible({ timeout: 30_000 });

  await page.goto("/steps/retrieval");
  await page.getByRole("button", { name: "What were the total downtime hours by rig in Q2 2024?" }).click();
  await expect(page.getByText("Lit fragments")).toBeVisible();
  await expect(page.getByRole("cell", { name: /Downtime = unplanned breakdowns only/ }).first()).toBeVisible();

  // Step 8: a wrong answer with a hint becomes a learned rule
  await page.goto("/steps/learning");
  await page.getByLabel("Question").fill("Which wellbores have not yet reached their planned total depth?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText(/Last answer/)).toBeVisible();
  await page.getByPlaceholder(/should be about/).fill("should be 8 rows");
  await page.getByRole("button", { name: "Wrong", exact: true }).click();
  await expect(page.getByText("matches hint").first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Approve & re-ask" }).click();
  await expect(page.getByText(/Approved “Learned/)).toBeVisible({ timeout: 30_000 });

  // Step 9
  await page.goto("/steps/memory");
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
  await page.goto("/steps/health");
  await expect(page).toHaveURL(/\/steps\/health$/);
  await expect(page.getByRole("heading", { name: "Context health check" })).toBeVisible();
  await page.goto("/login");
  await expect(page).toHaveURL(/\/(steps\/intent)?$/);
});

test("journey: steps unlock as you go, with one next action and checkmarks", async ({ page }) => {
  await guest(page);
  const nav = page.getByRole("navigation", { name: "Steps" });
  await expect(nav.getByRole("link", { name: /Sources/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: /Memory/ })).toHaveCount(0);
  await expect(nav.getByText(/more steps unlock as you go/)).toBeVisible();
  await discover(page);
  await page.goto("/steps/sources");
  await page.getByRole("link", { name: /Next: Step 3/ }).click();
  await expect(page.getByRole("heading", { name: "Messiness report" })).toBeVisible();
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
  await page.getByRole("link", { name: "Continue to data sources →" }).click();
  await page.getByRole("button", { name: /Lock desk pricing feed/ }).click();
  await expect(page.getByText("postgres://northstar/rate_locks")).toBeVisible();
  await expect(page.getByText(/newest first by lock_date/)).toBeVisible();
  await expect(page.locator("aside").getByText("NorthStar Lending")).toBeVisible();

  await page.goto("/steps/answer");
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
  await page.goto("/steps/memory");
  await expect(page.getByText("Before you look")).toBeVisible();
  await expect(page.getByText("Heatmap: which document fixed which question")).toHaveCount(0);
  await page.getByRole("button", { name: "Accuracy goes up" }).click();
  await expect(page.getByText(/Not quite: it goes down/)).toBeVisible();
  await expect(page.getByText("Heatmap: which document fixed which question")).toBeVisible();
});

test.describe("phone width", () => {
  test.use({ viewport: { width: 375, height: 800 } });
  for (const path of ["/", "/steps/intent", "/steps/sources", "/steps/messiness", "/steps/context", "/steps/health", "/steps/retrieval", "/steps/answer", "/steps/learning", "/steps/memory"]) {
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
    await expect(page.locator("#mobile-nav").getByRole("link", { name: /Sources/ })).toBeVisible();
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
  const next = page.getByRole("link", { name: /Next: Step 3/ });
  await page.mouse.wheel(0, 5000);
  await expect(next).toBeInViewport();
});

test("Wis appears only on the profile summary and refines it by chat", async ({ page }) => {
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
  await expect(page.getByRole("heading", { name: "Now let's explore your data" })).toBeVisible();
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
