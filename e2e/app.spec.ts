import { expect, test, type Page } from "@playwright/test";

async function guest(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Continue as guest" }).click();
  await expect(page.getByRole("heading", { name: /memory for what business data means/i })).toBeVisible();
}

test("guest walks through all nine steps", async ({ page }) => {
  await guest(page);

  // Step 1
  await page.goto("/steps/intent");
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByText("Looks like drilling operations")).toBeVisible();
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Yes →" }).click();
  await page.getByRole("button", { name: "← Not us" }).click();
  await expect(page.getByText("Same word, different meaning")).toBeVisible();
  await page.getByRole("button", { name: /Only unplanned breakdowns/ }).click();
  await page.getByRole("button", { name: "Accept" }).first().click();
  await expect(page.getByText(/^Because you care about/)).toBeVisible();
  await page.getByRole("button", { name: "Save intent profile" }).click();
  await expect(page.getByText(/Saved intent_profile.json/)).toBeVisible();

  // Step 2
  await page.goto("/steps/sources");
  await page.getByRole("button", { name: /NPT classification manual/ }).click();
  await expect(page.getByLabel("Coverage strip")).toBeVisible();
  await expect(page.getByText("Downtime means unplanned breakdown time only", { exact: false })).toBeVisible();

  // Step 3
  await page.goto("/steps/messiness");
  await expect(page.getByText(/duplicate another row except for report_id/)).toBeVisible();
  await expect(page.getByText(/looks like metres vs feet/)).toBeVisible();

  // Step 4
  await page.goto("/steps/context");
  await page.getByRole("button", { name: "Extract", exact: true }).click();
  await expect(page.getByText("Tokens saved by lean text")).toBeVisible({ timeout: 30_000 });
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
  await page.getByRole("button", { name: "👎 Wrong" }).click();
  await expect(page.getByText("matches hint").first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Approve & re-ask" }).click();
  await expect(page.getByText(/Approved “Learned/)).toBeVisible({ timeout: 30_000 });

  // Step 9
  await page.goto("/steps/memory");
  await page.getByRole("button", { name: "Run consolidation" }).click();
  await expect(page.getByText("Moved in the last consolidation")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("The ladder: accuracy after each step")).toBeVisible();
  await expect(page.getByText("Heatmap: which document fixed which question")).toBeVisible();
});

test("admin can invite and the invite creates an account", async ({ page, browser }) => {
  await page.goto("/login");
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
  await p2.goto("/login");
  await p2.getByRole("tab", { name: "Use an invite" }).click();
  await p2.getByLabel("Invite code").fill(code);
  await p2.getByLabel("Your name").fill("Sam");
  await p2.getByLabel("Email").fill(`sam+${Date.now()}@example.com`);
  await p2.getByLabel("Password").fill("correct horse battery");
  await p2.getByRole("button", { name: "Create account" }).click();
  await expect(p2.getByRole("heading", { name: /memory for what business data means/i })).toBeVisible();
  await ctx.close();
});

test("pages require a session", async ({ page }) => {
  await page.goto("/steps/health");
  await expect(page).toHaveURL(/\/login/);
});
