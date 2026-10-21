import { describe, expect, it } from "vitest";
import { DOCS, FACTS } from "@/lib/procurement/acme";
import { compose, type Draft } from "@/lib/procurement/draft";
import { buildKB, recall } from "@/lib/procurement/kb";
import { loadTexts } from "@/lib/procurement/load";
import { parseRequest } from "@/lib/procurement/request";
import { EXAMPLES, P_STEPS, beats, scenesOf } from "@/lib/procurement/script";
import { STEPS } from "@/lib/steps";

const texts = loadTexts();
const kb = buildKB(texts);
const [RFQ_BOXES, RFQ_COLD, RFQ_JARS] = EXAMPLES.rfq.map((e) => e.text);
const [NEG_B, NEG_C, NEG_E] = EXAMPLES.neg.map((e) => e.text);
const lines = (d: Draft) => d.sections.flatMap((s) => s.lines);
const textOf = (d: Draft) => [d.title, ...d.sections.flatMap((s) => [s.title, ...s.lines.map((l) => l.text)])].join("\n");

describe("the Acme Foods sample documents", () => {
  it("are all synthetic: a fictional company and suppliers known only by letter", () => {
    for (const d of DOCS) {
      const t = texts[d.id];
      expect(t.length, d.file).toBeGreaterThan(200);
      // Every supplier is "Supplier A" to "Supplier K"; nothing else is named as a supplier.
      expect(t.match(/Supplier(?! [A-K]\b)(?! (Code|Scorecards|Quality|List)\b)(?! Scorecard)\s+[A-Z][a-z]+/g), d.file).toBeNull();
    }
    expect(texts.policy).toContain("Acme Foods Pvt Ltd");
  });
  it("every fact the system learned points at the exact passage it came from, found once", () => {
    for (const f of kb.facts) {
      const t = texts[f.doc];
      expect(f.span.start, f.id).toBeGreaterThanOrEqual(0);
      expect(t.slice(f.span.start, f.span.end), f.id).toBe(f.quote);
      if (f.doc !== "prices") expect(t.indexOf(f.quote), f.id).toBe(t.lastIndexOf(f.quote));
      expect(f.label.length, f.id).toBeGreaterThan(5);
    }
    // Each document card has something to show.
    for (const d of DOCS) expect(kb.facts.some((f) => f.doc === d.id && f.key), d.id).toBe(true);
    expect(new Set(kb.facts.map((f) => f.id)).size).toBe(kb.facts.length);
    expect(FACTS.length).toBeGreaterThan(50);
  });
  it("reads 12 months of prices for 3 items, and invoices whose amounts add up", () => {
    expect(Object.keys(kb.series).sort()).toEqual(["boxes", "cold", "film"]);
    for (const s of Object.values(kb.series)) expect(s!.points).toHaveLength(12);
    expect(kb.invoices.length).toBeGreaterThanOrEqual(6);
    for (const i of kb.invoices) expect(i.qty * i.price, i.no).toBeCloseTo(i.amount, 2);
    expect(kb.invoices.filter((i) => i.price > i.contractPrice).map((i) => i.no)).toEqual(["INV-B-2609"]);
  });
  it("the knowledge has the policies, past RFQs, contracts and scorecards the brief asks for", () => {
    expect(texts.policy).toMatch(/at least 3 written quotes/);
    expect(texts.payment).toMatch(/60 days/);
    expect(texts.payment).toMatch(/45 days/);
    expect(texts.scorecards.match(/^\| Supplier [A-E] \|/gm)).toHaveLength(5);
    expect(texts.scorecards).toMatch(/Failed/);
    expect(DOCS.filter((d) => d.kind === "Past RFQ")).toHaveLength(3);
    expect(DOCS.filter((d) => d.kind === "Contract")).toHaveLength(2);
    for (const id of ["contractB", "contractC"] as const) expect(texts[id]).toMatch(/Price adjustment[\s\S]*Penalties[\s\S]*/);
  });
});

describe("reading a request", () => {
  it("finds the category, quantity, schedule, sites and supplier", () => {
    expect(parseRequest(RFQ_BOXES)).toMatchObject({ cat: "boxes", qty: 50000, unit: null, per: "month", months: 12, sites: ["pune"] });
    expect(parseRequest(RFQ_COLD)).toMatchObject({ cat: "cold", qty: 350, unit: "trips", per: "month", months: 12, sites: ["pune", "mumbai"] });
    expect(parseRequest(RFQ_JARS)).toMatchObject({ cat: null, item: "glass jars (500 ml)", qty: 10000, months: null });
    expect(parseRequest(NEG_B)).toMatchObject({ cat: "film", supplier: "B" });
    expect(parseRequest("Create an RFQ for 20 tonnes a month of BOPP film for the Nashik plant")).toMatchObject({ cat: "film", qty: 20, unit: "tonnes", per: "month", sites: ["nashik"] });
    expect(parseRequest("Prepare for a price negotiation with Supplier A for laminated pouches.")).toMatchObject({ cat: null, item: "laminated pouches", supplier: "A" });
  });
});

describe("the side-by-side drafts", () => {
  const all = [...EXAMPLES.rfq.map((e) => compose("rfq", e.text, kb)), ...EXAMPLES.neg.map((e) => compose("neg", e.text, kb))];

  it("score the same ten checks on both drafts, and company context wins every example", () => {
    expect(all.map((o) => [o.score.generic, o.score.grounded])).toEqual([[3, 9], [3, 9], [4, 7], [3, 9], [3, 8], [3, 7]]);
    for (const o of all) {
      expect(o.checks).toHaveLength(10);
      expect(o.score.grounded).toBeGreaterThan(o.score.generic);
    }
  });

  it("the corrugated-box RFQ shows each difference with a tag and its source", () => {
    const o = compose("rfq", RFQ_BOXES, kb);
    const tagged = (tag: string) => lines(o.grounded).find((l) => l.tag === tag);
    const docs = (tag: string) => [...new Set(tagged(tag)!.cites.map((id) => kb.byId.get(id)!.doc))];
    expect(docs("Used 60-day payment terms")).toContain("payment");
    expect(docs("Excluded Supplier D, failed last audit")).toContain("scorecards");
    expect(docs("Added sustainability clause")).toContain("policy");
    expect(docs("Suggested 3 suppliers from past RFQ results")).toContain("rfq2");
    expect(tagged("Suggested 3 suppliers from past RFQ results")!.text).not.toMatch(/Supplier D/);
    expect(textOf(o.grounded)).toMatch(/Rs 1\.67 crore a year[\s\S]*11\.6% over plan/);
    expect(textOf(o.grounded)).toMatch(/CFO/);
  });

  it("every company-specific line in a grounded draft cites the facts it rests on, and only facts that exist", () => {
    const COMPANY = /Supplier [A-K]\b|Rs \d|\d+%|\d+ days|RFQ-\d|index|crore|lakh|FSC|MSME|CFO|Code of Conduct|Annual Procurement Plan/;
    for (const o of all) {
      for (const l of lines(o.grounded)) {
        for (const id of l.cites) expect(kb.byId.has(id), id).toBe(true);
        // Request-derived lines (scope, deadline) and honest gaps need no source.
        if (l.tone || l.pair === "scope" || l.pair === "due") continue;
        const fromRequest = l.text.replace(/Supplier [A-K]/g, (m) => (o.request.text.includes(m) ? "" : m));
        if (COMPANY.test(fromRequest)) expect(l.cites.length, `${o.request.text}: ${l.text}`).toBeGreaterThan(0);
      }
    }
  });

  it("the generic draft uses the request alone: no company facts", () => {
    for (const o of all) {
      const t = textOf(o.generic).replace(o.request.supplier ? `Supplier ${o.request.supplier}` : "\u0000", "");
      expect(t, o.request.text).not.toMatch(/Supplier [A-K]\b|60 days|45 days|RFQ-\d|Rs \d|MSME|FSC|crore/);
      expect(lines(o.generic).every((l) => l.cites.length === 0 && !l.tag)).toBe(true);
    }
  });

  it("says “I don't know” where the knowledge runs out, instead of guessing", () => {
    const b = compose("neg", NEG_B, kb);
    const gap = lines(b.grounded).find((l) => l.tone === "gap")!;
    expect(gap.text).toMatch(/^I don't know .*resin index isn't in your documents/);
    expect(b.checks.find((c) => c.id === "index")!.grounded).toEqual({ ok: false, note: "No index data: said so" });
    const jars = compose("rfq", RFQ_JARS, kb);
    expect(lines(jars.grounded).map((l) => l.text)).toContain("No past pricing for this item. Add data or set a target manually.");
    expect(lines(jars.grounded).filter((l) => l.tone === "gap").length).toBeGreaterThanOrEqual(2);
    // A brief for an item with no history doesn't make up a target.
    const pouches = compose("neg", "Prepare for a price negotiation with Supplier A for laminated pouches.", kb);
    expect(textOf(pouches.grounded)).toMatch(/No past pricing for this item/);
    expect(textOf(pouches.grounded)).not.toMatch(/Target Rs/);
  });

  it("negotiation targets come from the price history and the contract, not a rule of thumb", () => {
    const b = textOf(compose("neg", NEG_B, kb).grounded);
    expect(b).toMatch(/Target Rs 178\/kg: the Sep 2026 market price/);
    expect(b).toMatch(/recover Rs 72,800/);
    expect(b).toMatch(/Two months under 90% lets you move up to 30% of volume/);
    expect(b).toMatch(/Payment stays at 60 days/);
    expect(textOf(compose("neg", NEG_B, kb).generic)).toMatch(/5–10%/);
    // Supplier C is already below the market: hold the price, don't push for a cut.
    expect(textOf(compose("neg", NEG_C, kb).grounded)).toMatch(/Target: hold at Rs 27\.50\/box/);
    expect(textOf(compose("neg", NEG_E, kb).grounded)).toMatch(/no contract with Supplier E/);
  });

  it("the facts come from the app's retrieval engine: what a request lights up is what the draft may use", () => {
    for (const o of all) {
      const { known } = recall(kb, o.request.text);
      for (const id of o.used) expect(known.has(id), `${o.request.text}: ${id}`).toBe(true);
      expect(o.lit).toBeGreaterThan(o.used.length - 1);
    }
    // Facts about another category stay dark.
    const { known } = recall(kb, RFQ_BOXES);
    expect(known.has("cb.adjust")).toBe(false);
    expect(known.has("cc.adjust")).toBe(true);
  });
});

describe("the timeline", () => {
  const out = { rfq: compose("rfq", RFQ_BOXES, kb), neg: compose("neg", NEG_B, kb) };
  const b = beats(out);

  it("keeps the app's eight steps; Steps 3 to 8 carry the app's own names", () => {
    expect(P_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(P_STEPS.slice(2).map((s) => s.short)).toEqual(STEPS.slice(2).map((s) => s.short));
    expect(P_STEPS.slice(2).map((s) => s.title)).toEqual(STEPS.slice(2).map((s) => s.title));
    expect(P_STEPS.map((s) => s.short)).toEqual(["Needs", "Knowledge model", "Sources", "Tag & extract", "Health & readiness", "Retrieval & answer", "Learning & memory", "Review & launch"]);
    // Step 6 is where the RFx and negotiation examples live.
    expect(P_STEPS[5].badge).toBe("RFx & negotiation");
  });

  it("plays like /demo: a title card per step, then its scenes, then the end; Step 6 is the longest", () => {
    const ms = b.reduce((a, x) => a + x.ms, 0);
    expect(ms).toBeGreaterThan(2 * 60_000);
    expect(ms).toBeLessThan(3.5 * 60_000);
    for (const s of P_STEPS) {
      const own = b.filter((x) => x.step === s.n);
      expect(own[0].kind, `step ${s.n}`).toBe("title");
      expect(own.filter((x) => x.kind === "scene").length, `step ${s.n}`).toBeGreaterThan(0);
      expect(s.does, `step ${s.n}`).toHaveLength(3);
    }
    expect(b.at(-1)!.kind).toBe("end");
    const per = P_STEPS.map((s) => b.filter((x) => x.step === s.n).reduce((a, x) => a + x.ms, 0));
    expect(Math.max(...per)).toBe(per[5]);
    // Sources, Tag & extract and Health & readiness follow the app's pages, as /demo does.
    expect(scenesOf(3, out).map((s) => s.caption)).toContain("Open any system to look inside.");
    expect(scenesOf(4, out).map((s) => s.caption)).toEqual(["Click Extract.", "Ten KPIs show what was found.", "Each document, with what it learned.", "Explore the knowledge graph."]);
    expect(scenesOf(5, out).map((s) => s.caption)).toEqual(["One readiness score.", "Resolve with AI, or choose yourself.", "Settle conflicting values."]);
    // The score captions say the real numbers.
    expect(scenesOf(6, out).find((s) => s.id === "rfq-score")!.caption).toBe("Company fit: 3/10 versus 9/10.");
  });
});
