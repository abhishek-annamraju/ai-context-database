// Usage: start the app on :3100 (scripts/serve.sh), then `node scripts/contrast-check.mjs`. Needs Playwright Chromium.
// Measures every text element in Step 1 against the actual pixels behind it (text hidden), per industry and width.
// `node scripts/contrast-check.mjs --model` checks Step 2 (overview, a collection, review, item profiles, the deck and the map) instead.
import { chromium } from "playwright";
import sharp from "sharp";
const b = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });
const lum = (r, g, bl) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl); };
let worst = 99, count = 0;
async function check(p, label, scope = "main section *") {
  await p.addStyleTag({ content: "*, *::before, *::after { transition: none !important; animation: none !important; }" });
  await p.waitForTimeout(700);
  await p.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 20000 }).catch(() => {});
  await p.evaluate(() => document.querySelectorAll("[data-cc]").forEach((e) => e.removeAttribute("data-cc")));
  const n = await p.evaluate((scope) => { let k = 0; for (const e of document.querySelectorAll(scope)) { if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && e.getClientRects().length && !e.closest(".sr-only") && !e.closest("[aria-hidden=true]")) e.setAttribute("data-cc", String(k++)); } return k; }, scope);
  for (let k = 0; k < n; k++) {
    const el = p.locator(`[data-cc="${k}"]`);
    if (!(await el.isVisible())) continue;
    await el.scrollIntoViewIfNeeded();
    // keep the element clear of the sticky phone header
    if ((await el.boundingBox()).y < 90) await p.evaluate(() => window.scrollBy(0, -140));
    await p.waitForTimeout(150);
    const it = await el.evaluate((e) => { const rg = document.createRange(); rg.selectNodeContents(e); const r = rg.getBoundingClientRect(); const cs = getComputedStyle(e); return { t: e.textContent.trim().slice(0, 40), c: cs.color, size: parseFloat(cs.fontSize), weight: Number(cs.fontWeight), x: r.x, y: r.y, w: r.width, h: r.height }; });
    if (it.c.includes("0)") || it.w < 2) continue;
    const tag = await p.addStyleTag({ content: `[data-cc="${k}"], [data-cc="${k}"] * { color: transparent !important; text-shadow: none !important; transition: none !important; }` });
    const buf = await p.screenshot();
    await tag.evaluate((n) => n.remove());
    const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
    const [r, g, bl] = it.c.match(/[\d.]+/g).map(Number); const lt = lum(r, g, bl);
    let wb = null;
    for (let y = Math.max(0, Math.floor(it.y)); y < Math.min(info.height, it.y + it.h); y += 2)
      for (let x = Math.max(0, Math.floor(it.x)); x < Math.min(info.width, it.x + it.w); x += 2) {
        const i = (y * info.width + x) * info.channels; const L = lum(data[i], data[i + 1], data[i + 2]);
        if (wb === null || Math.abs(L - lt) < Math.abs(wb - lt)) wb = L;
      }
    if (wb === null) continue;
    count++;
    const ratio = (Math.max(wb, lt) + 0.05) / (Math.min(wb, lt) + 0.05);
    const need = it.size >= 24 || (it.size >= 18.66 && it.weight >= 700) ? 3 : 4.5;
    worst = Math.min(worst, ratio / need);
    if (ratio < need) console.log("LOW", label, ratio.toFixed(2), "need", need, JSON.stringify(it.t));
  }
}
if (process.argv.includes("--model")) {
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
    const base = process.env.E2E_BASE_URL || "http://localhost:3100";
    await p.goto(base + "/"); await p.getByRole("heading", { name: "What industry do you work in?" }).waitFor();
    await p.getByRole("button", { name: /Energy/ }).click();
    await p.locator("fieldset button").first().click();
    await p.getByRole("button", { name: "Continue →" }).click();
    await p.locator("main section ul button").first().click();
    await p.getByRole("button", { name: "Continue →" }).click();
    for (let i = 0; i < 4 && (await p.getByRole("heading", { name: "Same word, different meaning" }).isVisible()); i++) { await p.locator('input[type="radio"]').first().check(); await p.getByRole("button", { name: "Continue →" }).click(); await p.waitForTimeout(400); }
    await p.getByRole("button", { name: "Looks good →" }).click();
    await p.waitForTimeout(800);
    for (const [path, label, scope] of [["/steps/model", "overview", "main *"], ["/steps/model?view=collection&family=concept", "collection", "main *"], ["/steps/model?view=review", "review", "main *"], ["/steps/model?view=taxonomy", "taxonomy", "main *"]]) {
      await p.goto(base + path); await p.waitForTimeout(1200);
      await check(p, `${w} ${label}`, scope);
    }
    for (const [path, label] of [["/steps/model?view=deck&family=metric", "deck"], ["/steps/model?view=relationships", "map"], ["/steps/model?item=doc.request_for_quotation", "document profile"], ["/steps/model?item=entity.wellbore", "entity profile"], ["/steps/model?item=metric.cost_per_foot", "metric profile"], ["/steps/model?item=rule.report_day", "rule profile"], ["/steps/model?item=field.measured_depth_ft", "field profile"]]) {
      await p.goto(base + path); await p.waitForTimeout(1200);
      await check(p, `${w} ${label}`, "main *");
    }
    await p.goto(base + "/steps/model?item=term.downtime"); await p.waitForTimeout(1200);
    for (const more of ["How the AI uses it", "Trust & freshness", "Activity & origin"]) await p.getByText(more, { exact: true }).click();
    await p.waitForTimeout(600);
    await check(p, `${w} concept profile (all sections open)`, "main *");
  }
  console.log(`checked ${count} text elements; worst ratio vs requirement: ${worst.toFixed(2)}`);
  await b.close();
  process.exit(worst >= 1 ? 0 : 1);
}
for (const [w, h] of [[1440, 900], [390, 844]]) {
  for (const world of ["Energy", "Financial", "B2B"]) {
    const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
    await p.goto((process.env.E2E_BASE_URL || "http://localhost:3100") + "/"); await p.getByRole("heading", { name: "What industry do you work in?" }).waitFor();
    if (world === "Energy") await check(p, `${w} world`);
    await p.getByRole("button", { name: new RegExp(world) }).click();
    await p.getByRole("heading", { name: "Which parts of the business do you work with?" }).waitFor();
    await p.locator("fieldset button").first().click();
    await check(p, `${w} ${world} areas`);
    await p.getByRole("button", { name: "Continue →" }).click();
    await p.getByRole("heading", { name: "What would you most like to know?" }).waitFor();
    await p.locator("main section ul button").first().click();
    await check(p, `${w} ${world} questions`);
    await p.getByRole("button", { name: "Continue →" }).click();
    await p.waitForTimeout(600);
    for (let i = 0; i < 4; i++) {
      if (!(await p.getByRole("heading", { name: "Same word, different meaning" }).isVisible())) break;
      await p.locator('input[type="radio"]').first().check();
      await check(p, `${w} ${world} meaning`);
      await p.getByRole("button", { name: "Continue →" }).click();
      await p.waitForTimeout(500);
    }
    await check(p, `${w} ${world} summary`);
    await p.getByRole("button", { name: "Looks good →" }).click();
    await p.getByRole("heading", { name: "Now let's explore your data" }).waitFor();
    await check(p, `${w} ${world} next`);
    await p.context().close();
  }
}
console.log(`checked ${count} text elements; worst ratio vs requirement: ${worst.toFixed(2)}`);
await b.close();
