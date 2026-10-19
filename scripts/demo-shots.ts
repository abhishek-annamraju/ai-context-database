/**
 * Captures the screenshots the /demo walkthrough plays over: one real run through the journey,
 * a viewport screenshot per scene, and the on-screen box of every element the walkthrough points
 * at, clicks or types into. Inputs are captured empty, so typing can be animated over them.
 *
 *   CONTEXT_DB_OFFLINE=1 npx next start -p 3100      (in another terminal, after a build)
 *   npm run demo:shots                                (E2E_BASE_URL to use another server)
 *
 * Writes public/demo/<id>.webp and lib/demo/shots.json. Rerun after UI changes.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";

const BASE = process.env.E2E_BASE_URL || "http://localhost:3100";
const W = 1440, H = 900;
const OUT = path.join(process.cwd(), "public", "demo");
const MANIFEST = path.join(process.cwd(), "lib", "demo", "shots.json");

type Box = { x: number; y: number; w: number; h: number };
const shots: Record<string, { w: number; h: number; src: string; url: string; targets: Record<string, Box> }> = {};

async function settle(page: Page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(400);
}

/** Scroll so `top` sits just under the sticky bar, then capture the viewport and the targets' boxes. */
async function shot(page: Page, id: string, targets: Record<string, Locator>, top?: Locator) {
  if (top) {
    await top.first().scrollIntoViewIfNeeded();
    await top.first().evaluate((el) => { el.scrollIntoView({ block: "start" }); window.scrollBy(0, -96); });
  }
  await settle(page);
  const boxes: Record<string, Box> = {};
  for (const [name, loc] of Object.entries(targets)) {
    const b = await loc.first().boundingBox({ timeout: 5000 }).catch(() => null);
    if (!b) { console.warn(`  ! ${id}: target "${name}" not found`); continue; }
    boxes[name] = { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
  }
  const png = await page.screenshot();
  await sharp(png).webp({ quality: 80 }).toFile(path.join(OUT, `${id}.webp`));
  shots[id] = { w: W, h: H, src: `/demo/${id}.webp`, url: new URL(page.url()).pathname + new URL(page.url()).search, targets: boxes };
  console.log(`  ✓ ${id} (${Object.keys(boxes).length} targets)`);
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, reducedMotion: "reduce", baseURL: BASE });
  // No tutorial popups over the screens.
  await ctx.addInitScript(() => localStorage.setItem("ctx.tips", "off"));
  const page = await ctx.newPage();
  page.setDefaultTimeout(30_000);
  const role = page.getByRole.bind(page);

  // ---------------------------------------------------------------- Step 1: discover
  await page.goto("/");
  await role("heading", { name: "What industry do you work in?" }).waitFor();
  await shot(page, "intent-world", { energy: role("button", { name: /Energy & Operations/ }), other: role("button", { name: /Something else/ }) });
  await role("button", { name: /Energy & Operations/ }).click();
  await role("heading", { name: "Which parts of the business do you work with?" }).waitFor();
  await shot(page, "intent-areas", { drilling: role("button", { name: /Drilling performance/ }), continue: role("button", { name: "Continue →" }) });
  await role("button", { name: /Drilling performance/ }).click();
  await role("button", { name: "Continue →" }).click();
  await role("heading", { name: "What would you most like to know?" }).waitFor();
  await shot(page, "intent-questions", {
    q1: role("button", { name: "How much downtime did each rig have last month?" }),
    q2: role("button", { name: "Which wells are drilling right now?" }),
    own: page.locator("section[aria-labelledby=sec-own] button").last(),
  });
  await role("button", { name: "How much downtime did each rig have last month?" }).click();
  await role("button", { name: "Which wells are drilling right now?" }).click();
  await page.getByText(/These hinge on what your team means by/).waitFor();
  await role("button", { name: "Continue →" }).click();
  const meaning = role("heading", { name: "Same word, different meaning" });
  await meaning.waitFor();
  await shot(page, "intent-meaning", { option: page.getByLabel(/Only unplanned breakdowns/), continue: role("button", { name: "Continue →" }) });
  await page.getByLabel(/Only unplanned breakdowns/).check();
  await role("button", { name: "Continue →" }).click();
  const learned = role("heading", { name: "Here's what we've learned" });
  await meaning.or(learned).waitFor();
  while (await meaning.isVisible()) {
    await page.getByLabel("It depends on the report").check();
    await role("button", { name: "Continue →" }).click();
    await page.waitForTimeout(300);
  }
  await learned.waitFor();
  await shot(page, "intent-summary", { summary: learned, looks: role("button", { name: "Looks good →" }) });
  await role("button", { name: "Looks good →" }).click();
  await role("heading", { name: "Next: your context database" }).waitFor();

  // ---------------------------------------------------------------- Step 2: context database
  await role("link", { name: "Continue to your context database →" }).click();
  await role("heading", { name: "Here's your context database." }).waitFor();
  await shot(page, "model-overview", {
    readiness: page.getByRole("region", { name: "Readiness" }),
    deck: role("button", { name: /Review deck/ }),
    map: role("button", { name: /Model map/ }),
    concepts: role("button", { name: /^Concepts & terminology/ }),
    rules: role("button", { name: /^Rules & policies/ }),
  }, page.getByRole("region", { name: "Readiness" }));
  const arch = page.getByRole("region", { name: "Three stores, and a memory that works like yours" });
  await arch.getByRole("button", { name: "Show" }).click();
  await shot(page, "model-stores", { stores: arch, memory: arch.getByText("Memory, like a brain", { exact: true }) }, arch);
  await arch.getByRole("button", { name: "Hide" }).click();
  await page.goto("/steps/model?item=term.downtime");
  await role("heading", { name: "Downtime", level: 2 }).waitFor();
  await shot(page, "model-item", {
    title: role("heading", { name: "Downtime", level: 2 }),
    meanings: page.getByText("Meanings in play").first(),
    edit: role("button", { name: /Edit$/ }),
  });
  await page.goto("/steps/model?view=deck&family=metric");
  await role("button", { name: /Keep/ }).waitFor();
  await shot(page, "model-deck", { card: page.getByRole("article").first(), keep: role("button", { name: /Keep/ }), notus: role("button", { name: /Not for us/ }) });
  await page.goto("/steps/model?view=relationships");
  await role("heading", { name: "Model map" }).waitFor();
  await shot(page, "model-map", { metrics: role("link", { name: /^Metrics & calculations, Metric/ }) });
  // Review: a blocker to settle, warnings to acknowledge, then approve, the way a person would.
  await page.goto("/steps/model?view=review");
  await role("heading", { name: "Review and approve the model" }).waitFor();
  await role("heading", { name: /Warnings \(\d+\)/ }).waitFor();
  const blocking = page.getByRole("region", { name: /Blocking/ });
  await shot(page, "model-review", {
    questions: page.getByText("Your questions").first(),
    blocking: blocking.getByRole("button", { name: "Open" }),
    approve: role("button", { name: "Approve model" }),
  });
  if (await blocking.count()) {
    await blocking.getByRole("button", { name: "Open" }).first().click();
    await role("button", { name: "Use this meaning" }).first().click();
    await page.getByText(/now means/).waitFor();
    await page.goto("/steps/model?view=review");
    await role("heading", { name: /Warnings \(\d+\)/ }).waitFor();
  }
  for (const box of await page.getByRole("checkbox", { name: /^Acknowledge:/ }).all()) await box.check();
  await role("button", { name: "Approve model" }).click();
  await page.getByText(/✓ Approved as version \d+/).waitFor();

  // ---------------------------------------------------------------- Step 3: sources
  await page.goto("/steps/sources");
  await role("button", { name: /Engineering shared drive/ }).waitFor();
  await shot(page, "sources", { drive: role("button", { name: /Engineering shared drive/ }), warehouse: role("button", { name: /warehouse/i }) });
  await role("button", { name: /Engineering shared drive/ }).click();
  const files = page.getByRole("list", { name: "Contents of Engineering shared drive" });
  await files.waitFor();
  await shot(page, "sources-drive", { list: files, npt: files.getByRole("button", { name: /NPT classification manual/ }) }, files);
  await files.getByRole("button", { name: /NPT classification manual/ }).click();
  const passage = page.getByText("Downtime means unplanned breakdown time only", { exact: false });
  await passage.waitFor();
  await shot(page, "sources-doc", { passage }, passage);

  // ---------------------------------------------------------------- Step 4: tag & extract
  await page.goto("/steps/context");
  await role("heading", { name: "Tag & extract information" }).waitFor();
  await shot(page, "context-start", { extract: role("button", { name: "Extract", exact: true }), sources: page.getByRole("checkbox").first() });
  await role("button", { name: "Extract", exact: true }).click();
  const kpis = page.getByRole("region", { name: "What extraction produced" });
  await kpis.waitFor({ timeout: 60_000 });
  await shot(page, "context-kpis", { kpis, first: kpis.getByRole("listitem").first(), next: role("button", { name: "Next KPIs" }) }, kpis);
  const xi = page.getByRole("region", { name: "Extracted information" });
  await shot(page, "context-info", { info: xi, metrics: xi.getByRole("tab", { name: /^Metrics & calculations/ }), search: page.getByLabel("Search extracted information") }, xi);
  const kg = page.getByRole("region", { name: "Knowledge graph" });
  const find = kg.getByLabel("Find a concept, rule, metric, or entity");
  await shot(page, "context-graph", { search: find, suggestions: kg.getByText("Unresolved conflicts") }, kg);
  await find.fill("cost per foot (finance)");
  await kg.getByRole("option").first().click();
  await kg.getByRole("heading", { level: 3, name: /Cost per foot \(Finance\)/ }).waitFor();
  await shot(page, "context-graph-open", { item: kg.getByRole("heading", { level: 3, name: /Cost per foot \(Finance\)/ }), conflicts: kg.getByText(/^conflicts with \(\d+\)$/), explore: kg.getByRole("button", { name: /^Explore / }) }, kg);

  // ---------------------------------------------------------------- Step 6: ask (before Step 5 settles the conflict, so the abstain shows)
  await page.goto("/steps/ask?tab=answer");
  await page.getByLabel("Question").waitFor();
  await shot(page, "ask-question", { question: page.getByLabel("Question"), ask: role("button", { name: "Ask", exact: true }) });
  await page.getByLabel("Question").fill("What is the cost per foot of wellbore W-001-MB?");
  await role("button", { name: "Ask", exact: true }).click();
  const abstain = page.getByText("Not enough context.");
  await abstain.waitFor();
  await shot(page, "ask-abstain", { abstain, persona: role("button", { name: /finance: exclude mobilisation/ }) }, abstain);
  await role("button", { name: /finance: exclude mobilisation/ }).click();
  const ans = page.getByText(/^Answer: /);
  await ans.waitFor();
  await shot(page, "ask-answer", { answer: ans, sql: page.getByText(/SELECT/).first() }, ans);
  await page.goto("/steps/ask?tab=retrieval");
  await role("button", { name: "What were the total downtime hours by rig in Q2 2024?" }).click();
  const lit = page.getByText("Lit fragments");
  await lit.waitFor();
  await shot(page, "ask-retrieval", { lit, rule: page.getByRole("cell", { name: /Downtime = unplanned breakdowns only/ }) }, lit);

  // ---------------------------------------------------------------- Step 5: messiness, health & readiness
  await page.goto("/steps/messiness");
  const ready = page.locator("section[aria-labelledby=ready-h]");
  await ready.waitFor({ timeout: 60_000 });
  await shot(page, "mess-ready", { score: ready.getByRole("img").first(), parts: page.getByRole("list", { name: "What the readiness score is made of" }), gain: ready.locator("div.border-t").getByRole("link").or(ready.locator("div.border-t").getByRole("button")).last() });
  await role("button", { name: /^Identity & duplicates/ }).click();
  const issues = page.getByRole("list", { name: "Clusters" });
  await shot(page, "mess-clusters", { clusters: issues, cluster: role("button", { name: /^Identity & duplicates/ }), details: role("button", { name: "Details" }) }, issues);
  await role("tab", { name: /^Resolve/ }).click();
  await page.getByLabel("Cluster").selectOption({ label: "Missing data" });
  await page.getByText("Wis recommends").first().waitFor();
  await shot(page, "mess-resolve", {
    issue: page.getByRole("article").first(),
    options: page.locator("fieldset").first(),
    ai: role("button", { name: /Resolve with AI/ }),
    save: role("button", { name: /Save my choice/ }),
  }, page.getByLabel("Cluster"));
  await role("tab", { name: /^Knowledge health/ }).click();
  const conf = role("heading", { name: /^Conflicting definitions/ });
  await conf.waitFor({ timeout: 60_000 });
  await shot(page, "mess-health", { conflicts: conf, branch: role("button", { name: /Branch by scope/ }) }, conf);

  // ---------------------------------------------------------------- Step 7: learning & memory
  await page.goto("/steps/learn?tab=feedback");
  await page.getByLabel("Question").fill("Which wellbores have not yet reached their planned total depth?");
  await role("button", { name: "Ask", exact: true }).click();
  await page.getByText(/Last answer/).waitFor();
  await shot(page, "learn-feedback", { hint: page.getByPlaceholder(/should be about/), wrong: role("button", { name: "Wrong", exact: true }), right: role("button", { name: "Right", exact: true }) }, page.getByText(/Last answer/));
  await page.getByPlaceholder(/should be about/).fill("should be 8 rows");
  await role("button", { name: "Wrong", exact: true }).click();
  await page.getByText("matches hint").first().waitFor({ timeout: 60_000 });
  await shot(page, "learn-variants", { match: page.getByText("matches hint"), approve: role("button", { name: "Approve & re-ask" }) }, page.getByText("matches hint"));
  await role("button", { name: "Approve & re-ask" }).click();
  await page.getByText(/Approved “Learned/).waitFor({ timeout: 60_000 });
  await page.goto("/steps/learn?tab=memory");
  await role("button", { name: "Accuracy goes down" }).waitFor();
  await shot(page, "learn-memory", { predict: role("button", { name: "Accuracy goes down" }), consolidate: role("button", { name: "Run consolidation" }) });
  await role("button", { name: "Accuracy goes down" }).click();
  await role("button", { name: "Run consolidation" }).click();
  await page.getByText("Moved in the last consolidation").waitFor({ timeout: 60_000 });
  await shot(page, "learn-ladder", { reveal: page.getByText(/Right: it goes down/), moved: page.getByText("Moved in the last consolidation") }, page.getByText(/Right: it goes down/));

  // ---------------------------------------------------------------- Step 8: review & launch
  await page.goto("/steps/launch");
  await role("button", { name: "Mark ready to launch" }).waitFor();
  await shot(page, "launch", { checklist: page.locator("main ul").first(), mark: role("button", { name: "Mark ready to launch" }) });

  // ---------------------------------------------------------------- Overview (shown first, captured last with the journey done)
  await page.goto("/");
  await role("heading", { name: "A memory for what business data means" }).waitFor();
  await shot(page, "overview", {
    title: role("heading", { name: "A memory for what business data means" }),
    next: page.locator("main").getByRole("link", { name: /Continue →|Begin →/ }),
    steps: page.locator("main ol").first(),
  });

  await browser.close();
  await mkdir(path.dirname(MANIFEST), { recursive: true });
  await writeFile(MANIFEST, JSON.stringify(shots, null, 1) + "\n");
  console.log(`Wrote ${Object.keys(shots).length} shots to public/demo and lib/demo/shots.json`);
}

main().catch((e) => { console.error(e); process.exit(1); });
