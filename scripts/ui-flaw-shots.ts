/**
 * Captures the screens /show-ui-flaws reviews: one real run through all 8 steps (the same route
 * the /demo capture takes), a viewport screenshot per page, and the on-screen box of every element
 * a flaw points at. Boxes come from locators, so the marks follow the layout when it is captured
 * again.
 *
 *   CONTEXT_DB_OFFLINE=1 npx next start -p 3100      (in another terminal, after a build)
 *   npm run ui-flaws:shots                            (E2E_BASE_URL to use another server)
 *
 * Writes public/ui-flaws/<id>.webp and lib/uiFlaws/shots.json. Rerun after UI changes, then check
 * lib/uiFlaws/flaws.ts still points at the right things.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";

const BASE = process.env.E2E_BASE_URL || "http://localhost:3100";
const W = 1440, H = 900;
const OUT = path.join(process.cwd(), "public", "ui-flaws");
const MANIFEST = path.join(process.cwd(), "lib", "uiFlaws", "shots.json");

type Box = { x: number; y: number; w: number; h: number };
const shots: Record<string, { w: number; h: number; src: string; url: string; targets: Record<string, Box> }> = {};

async function settle(page: Page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(500);
}

/** Scroll so `top` sits just under the sticky bar, then capture the viewport and the targets' boxes. */
async function shot(page: Page, id: string, targets: Record<string, Locator>, top?: Locator) {
  if (top) {
    await top.first().scrollIntoViewIfNeeded();
    await top.first().evaluate((el) => { el.scrollIntoView({ block: "start" }); window.scrollBy(0, -96); });
  } else {
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  await settle(page);
  const all = { ...common(page), ...targets };
  const boxes: Record<string, Box> = {};
  for (const [name, loc] of Object.entries(all)) {
    const b = await loc.first().boundingBox({ timeout: 3000 }).catch(() => null);
    if (!b || b.width < 2 || b.height < 2) { if (name in targets) console.warn(`  ! ${id}: target "${name}" not found`); continue; }
    // Only what is on screen: clip to the viewport.
    const x = Math.max(0, b.x), y = Math.max(0, b.y), r = Math.min(W, b.x + b.width), btm = Math.min(H, b.y + b.height);
    if (r - x < 2 || btm - y < 2) continue;
    boxes[name] = { x: Math.round(x), y: Math.round(y), w: Math.round(r - x), h: Math.round(btm - y) };
  }
  const png = await page.screenshot();
  await sharp(png).webp({ quality: 82 }).toFile(path.join(OUT, `${id}.webp`));
  const u = new URL(page.url());
  shots[id] = { w: W, h: H, src: `/ui-flaws/${id}.webp`, url: u.pathname + u.search, targets: boxes };
  console.log(`  ✓ ${id} (${Object.keys(boxes).length} targets)`);
}

/** Parts of the app shell every page has. */
function common(page: Page): Record<string, Locator> {
  const aside = page.locator("aside");
  return {
    sidebar: aside,
    journey: aside.getByText(/Your journey|steps? done/),
    domainCard: aside.getByText("Current domain").locator(".."),
    spend: aside.getByText(/AI spend/),
    topbar: page.locator("header").first(),
    heading: page.locator("main h1").first(),
  };
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, reducedMotion: "reduce", baseURL: BASE });
  await ctx.addInitScript(() => localStorage.setItem("ctx.tips", "off"));
  const page = await ctx.newPage();
  page.setDefaultTimeout(30_000);
  const role = page.getByRole.bind(page);
  const main = page.locator("main");

  // ---------------------------------------------------------------- Step 1: discover
  await page.goto("/");
  await role("heading", { name: "What industry do you work in?" }).waitFor();
  await shot(page, "intent-world", {
    cards: main.locator("button[aria-pressed]").first().locator(".."),
    energy: role("button", { name: /Energy & Operations/ }),
    other: role("button", { name: /Something else/ }),
    intro: main.getByText(/This helps us understand/),
    progress: main.getByText(/Discover · 1 of 5/).locator(".."),
  });
  await role("button", { name: /Energy & Operations/ }).click();
  await role("heading", { name: "Which parts of the business do you work with?" }).waitFor();
  await shot(page, "intent-areas", {
    grid: main.locator("fieldset"),
    drilling: role("button", { name: /Drilling performance/ }),
    icon: role("button", { name: /Drilling performance/ }).locator("span").first(),
    count: main.getByText(/15 questions to explore/),
    other: main.locator("label").filter({ hasText: "Other" }),
    continue: role("button", { name: "Continue →" }),
    back: role("button", { name: "← Back" }),
    intro: main.getByText(/Pick what's most relevant/),
  });
  await role("button", { name: /Drilling performance/ }).click();
  await role("button", { name: "Continue →" }).click();
  await role("heading", { name: "What would you most like to know?" }).waitFor();
  const firstQ = role("button", { name: "How much downtime did each rig have last month?" });
  await shot(page, "intent-questions", {
    section: page.locator("section[aria-labelledby=sec-drilling_performance], section[aria-labelledby^=sec-]").first(),
    q1: firstQ,
    circle: firstQ.locator("span").last(),
    showMore: role("button", { name: /^Show \d+ more$/ }),
    own: page.locator("section[aria-labelledby=sec-own]"),
    others: role("button", { name: /questions from other areas/ }),
    intro: main.getByText(/When you open your dashboard/),
    continue: role("button", { name: "Continue →" }),
  });
  await firstQ.click();
  await role("button", { name: "Which wells are drilling right now?" }).click();
  await page.getByText(/These hinge on what your team means by/).waitFor();
  await role("button", { name: "Continue →" }).click();
  const meaning = role("heading", { name: "Same word, different meaning" });
  await meaning.waitFor();
  await shot(page, "intent-meaning", {
    photo: main.locator("fieldset").locator("xpath=preceding-sibling::div[1]"),
    options: main.locator("fieldset"),
    first: main.locator("fieldset label").first(),
    depends: page.getByLabel("It depends on the report").locator(".."),
    later: main.getByText("You can change this later."),
    progress: main.getByText(/Discover · 4 of 5/).locator(".."),
    continue: role("button", { name: "Continue →" }),
  });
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
  await shot(page, "intent-summary", {
    profile: main.getByText("Focus areas").locator("../../.."),
    oneLine: main.getByText("In one line", { exact: false }).locator(".."),
    map: main.getByText("See it as a map"),
    wis: main.getByText("Ask Wis to refine it further").locator("../.."),
    roles: main.getByText(/Who's asking/).locator(".."),
    looks: role("button", { name: "Looks good →" }),
  });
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
    metrics: role("button", { name: /^Metrics & calculations/ }),
    attention: main.getByText(/need attention/).first(),
  }, page.getByRole("region", { name: "Readiness" }));
  await page.goto("/steps/model?item=term.downtime");
  await role("heading", { name: "Downtime", level: 2 }).waitFor();
  await shot(page, "model-item", {
    title: role("heading", { name: "Downtime", level: 2 }),
    meanings: page.getByText("Meanings in play").first(),
    edit: role("button", { name: /Edit$/ }),
  });
  await page.goto("/steps/model?view=deck&family=metric");
  await role("button", { name: /Keep/ }).waitFor();
  await shot(page, "model-deck", {
    card: page.getByRole("article").first(),
    keep: role("button", { name: /Keep/ }),
    notus: role("button", { name: /Not for us/ }),
    tweak: role("button", { name: /Tweak/ }),
    counter: main.getByText(/confirmed ·/).first(),
    legend: main.getByText(/Keep = /),
  });
  await page.goto("/steps/model?view=relationships");
  await role("heading", { name: "Model map" }).waitFor();
  await shot(page, "model-map", {
    graph: main.locator("svg").first(),
    metrics: role("link", { name: /^Metrics & calculations, Metric/ }),
    connected: main.getByText("Most connected").locator(".."),
    find: page.getByLabel("Find an item"),
  });
  await page.goto("/steps/model?view=review");
  await role("heading", { name: "Review and approve the model" }).waitFor();
  await role("heading", { name: /Warnings \(\d+\)/ }).waitFor();
  const blocking = page.getByRole("region", { name: /Blocking/ });
  await shot(page, "model-review", {
    questions: page.getByText("Your questions").first().locator(".."),
    uses: main.getByText(/^Uses /).first(),
    blocking,
    open: blocking.getByRole("button", { name: "Open" }),
    warnings: role("heading", { name: /Warnings \(\d+\)/ }),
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
  await shot(page, "sources", {
    coverage: main.getByText(/How your sources fill the context database/).locator("../.."),
    gap: main.getByText(/priority terms/),
    drive: role("button", { name: /Engineering shared drive/ }),
    warehouse: role("button", { name: /warehouse/i }),
    todo: main.getByText(/Open a few systems/),
  });
  await role("button", { name: /Engineering shared drive/ }).click();
  const files = page.getByRole("list", { name: "Contents of Engineering shared drive" });
  await files.waitFor();
  await files.getByRole("button", { name: /NPT classification manual/ }).click();
  const passage = page.getByText("Downtime means unplanned breakdown time only", { exact: false });
  await passage.waitFor();
  await shot(page, "sources-doc", {
    panelHead: page.locator("#system-title").locator("../.."),
    list: files,
    viewer: passage.locator("../.."),
    passage,
    download: role("button", { name: /Download/ }),
  }, page.locator("#system-title"));

  // ---------------------------------------------------------------- Step 4: tag & extract
  await page.goto("/steps/context");
  await role("heading", { name: "Tag & extract information" }).waitFor();
  await shot(page, "context-start", {
    form: role("button", { name: "Extract", exact: true }).locator(".."),
    extract: role("button", { name: "Extract", exact: true }),
    sources: page.getByRole("checkbox").first(),
    claude: main.getByText(/Use Claude for extraction/),
    note: main.getByText(/already live here/),
  });
  await role("button", { name: "Extract", exact: true }).click();
  const kpis = page.getByRole("region", { name: "What extraction produced" });
  await kpis.waitFor({ timeout: 60_000 });
  await shot(page, "context-kpis", {
    kpis,
    first: kpis.getByRole("listitem").first(),
    cut: kpis.getByRole("listitem").nth(4),
    next: role("button", { name: "Next KPIs" }),
    details: kpis.getByText("Details").first(),
  }, kpis);
  const xi = page.getByRole("region", { name: "Extracted information" });
  await shot(page, "context-info", {
    info: xi,
    tabs: xi.getByRole("tablist").first(),
    toggle: xi.getByRole("button", { name: /Document chunks/ }).locator(".."),
    card: xi.getByRole("listitem").first(),
    chips: xi.getByRole("listitem").nth(1).locator("ul, p").filter({ hasText: /•|\+\d/ }).first(),
    search: page.getByLabel("Search extracted information"),
  }, xi);
  const kg = page.getByRole("region", { name: "Knowledge graph" });
  const find = kg.getByLabel("Find a concept, rule, metric, or entity");
  await find.fill("cost per foot (finance)");
  await kg.getByRole("option").first().click();
  await kg.getByRole("heading", { level: 3, name: /Cost per foot \(Finance\)/ }).waitFor();
  await shot(page, "context-graph", {
    graph: kg.getByText(/^\d+ shown of \d+$/).locator("xpath=ancestor::div[2]"),
    labels: kg.locator("svg").getByText(/^conflicts with$/).first(),
    panel: kg.getByRole("heading", { level: 3, name: /Cost per foot \(Finance\)/ }).locator(".."),
    connections: kg.getByText(/^Connections \(\d+\)$/),
    help: kg.getByText(/expands connections/),
  }, kg);

  // ---------------------------------------------------------------- Step 5: messiness, health & readiness
  await page.goto("/steps/messiness");
  const ready = page.locator("section[aria-labelledby=ready-h]");
  await ready.waitFor({ timeout: 60_000 });
  await shot(page, "mess-ready", {
    score: ready.getByRole("img").first(),
    verdict: ready.getByText(/Not ready yet|Ready/).first(),
    parts: page.getByRole("list", { name: "What the readiness score is made of" }),
    why: ready.getByText(/^Why /).first(),
    tiles: main.getByText("High-severity issues").locator("../.."),
    tabs: role("tablist").first(),
    clusters: page.getByRole("list", { name: "Clusters" }),
  });
  await role("tab", { name: /^Resolve/ }).click();
  await page.getByLabel("Cluster").selectOption({ label: "Missing data" });
  await page.getByText("Wis recommends").first().waitFor();
  await shot(page, "mess-resolve", {
    filter: page.getByLabel("Cluster"),
    issue: page.getByRole("article").first(),
    how: main.getByText("How we found it.").locator(".."),
    options: page.locator("fieldset").first(),
    scores: page.locator("fieldset").first().getByText(/^\d+$/).first(),
    ai: role("button", { name: /Resolve with AI/ }),
    save: role("button", { name: /Save my choice/ }),
  }, page.getByLabel("Cluster"));
  await role("tab", { name: /^Knowledge health/ }).click();
  const conf = role("heading", { name: /^Conflicting definitions/ });
  await conf.waitFor({ timeout: 60_000 });
  await shot(page, "mess-health", {
    conflicts: conf.locator("../.."),
    values: main.getByText(/\[.*_memo, B\]|\[metrics, D\]/).first().locator(".."),
    branch: role("button", { name: /Branch by scope/ }),
    technical: main.getByText("Technical check (for data engineers)").first(),
    collapsed: main.getByText(/Too long to send/).first(),
  }, conf);

  // ---------------------------------------------------------------- Step 6: retrieval & answer
  await page.goto("/steps/ask?tab=answer");
  await page.getByLabel("Question").waitFor();
  await page.getByLabel("Question").fill("What is the cost per foot of wellbore W-001-MB?");
  await role("button", { name: "Ask", exact: true }).click();
  const ans = page.getByText(/^Answer: |Not enough context\./).first();
  await ans.waitFor();
  await shot(page, "ask-answer", {
    question: page.getByLabel("Question"),
    ask: role("button", { name: "Ask", exact: true }),
    answer: ans.locator(".."),
    sql: page.getByText(/SELECT/).first(),
    tabs: role("tablist").first(),
    checks: main.getByText("Checks", { exact: true }).locator(".."),
    examples: main.getByRole("button", { name: /TRIR safety rate/ }).locator(".."),
    todo: main.getByText(/Ask a question, then try/),
  });
  await page.goto("/steps/ask?tab=retrieval");
  await role("button", { name: "What were the total downtime hours by rig in Q2 2024?" }).click();
  const lit = page.getByText("Lit fragments");
  await lit.waitFor();
  await shot(page, "ask-retrieval", {
    lit: lit.locator(".."),
    glow: main.getByRole("columnheader", { name: "GLOW" }),
    table: main.getByRole("table").first(),
    rule: page.getByRole("cell", { name: /Downtime = unplanned breakdowns only/ }),
    examples: role("button", { name: "What were the total downtime hours by rig in Q2 2024?" }).locator(".."),
  }, lit);

  // ---------------------------------------------------------------- Step 7: learning & memory
  await page.goto("/steps/learn?tab=feedback");
  await page.getByLabel("Question").fill("Which wellbores have not yet reached their planned total depth?");
  await role("button", { name: "Ask", exact: true }).click();
  await page.getByText(/Last answer/).waitFor();
  await shot(page, "learn-feedback", {
    last: page.getByText(/Last answer/).locator(".."),
    hint: page.getByPlaceholder(/should be about/),
    wrong: role("button", { name: "Wrong", exact: true }),
    right: role("button", { name: "Right", exact: true }),
    tabs: role("tablist").first(),
    sql: main.locator("pre, code").filter({ hasText: "SELECT" }).first(),
    eval: main.getByText("Your workspace on the eval set").locator(".."),
  }, page.getByText(/Last answer/));
  await page.goto("/steps/learn?tab=memory");
  await role("button", { name: "Accuracy goes down" }).waitFor();
  await shot(page, "learn-memory", {
    predict: role("button", { name: "Accuracy goes down" }).locator(".."),
    consolidate: role("button", { name: "Run consolidation" }),
    tiers: main.getByText("FRONT OF MIND", { exact: false }).first().locator("../.."),
    chart: main.getByText("Memory view").locator("../.."),
    tabs: role("tablist").first(),
  });

  // ---------------------------------------------------------------- Step 8: review & launch
  await page.goto("/steps/launch");
  await role("button", { name: "Mark ready to launch" }).waitFor();
  await shot(page, "launch", {
    checklist: main.locator("ul").first(),
    mark: role("button", { name: "Mark ready to launch" }),
    first: main.locator("ul").first().locator("li").first(),
    warn: main.locator("ul").first().locator("li").filter({ hasText: "Fix" }).first(),
    accuracy: main.getByText("Accuracy", { exact: true }).locator(".."),
    limits: main.getByText("Known limitations").locator(".."),
    todo: main.getByText(/Check each item/),
  });

  await browser.close();
  await mkdir(path.dirname(MANIFEST), { recursive: true });
  await writeFile(MANIFEST, JSON.stringify({ captured: new Date().toISOString().slice(0, 10), shots }, null, 1) + "\n");
  console.log(`Wrote ${Object.keys(shots).length} shots to public/ui-flaws and lib/uiFlaws/shots.json`);
}

main().catch((e) => { console.error(e); process.exit(1); });
