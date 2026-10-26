import { describe, expect, it } from "vitest";
import { buildBook } from "@/lib/demos/revenue/book";
import { score } from "@/lib/demos/revenue/checks";
import { DATA, SOURCES } from "@/lib/demos/revenue/data";
import { approvedArr, type LearnedRule } from "@/lib/demos/revenue/glossary";
import { buildRevenueKB } from "@/lib/demos/revenue/kb";
import { HINTS, approve, proposeFromHint } from "@/lib/demos/revenue/learning";
import { evaluate } from "@/lib/demos/revenue/metrics";
import { accountIn, answer, ask, makeCtx, route } from "@/lib/demos/revenue/offlineCompiler";
import { ABSTAIN_CASES, QUESTIONS, forPersona, grade } from "@/lib/demos/revenue/questions";
import { ROLES, VIEWERS, viewFor } from "@/lib/demos/revenue/roles";
import { SKILLS, runSkill } from "@/lib/demos/revenue/skills";
import { weekDiff } from "@/lib/demos/revenue/snapshot";
import { SURFACES, toSurface } from "@/lib/demos/revenue/surfaces";
import type { RevenueData } from "@/lib/demos/revenue/types";

const kb = buildRevenueKB(DATA);
const ARR: LearnedRule = approve(proposeFromHint(kb, "ARR = finance definition")!, "What is new ARR this quarter?", "2025-09-24", 1);
const plain = makeCtx(kb), learned = makeCtx(kb, [ARR]);
const validCites = (k: typeof kb, a: ReturnType<typeof answer>) => a.lines.every((l) => l.cites.length > 0 && l.cites.every((c) => k.byId.get(c.passage)?.text.includes(c.quote.replace(/…$/, ""))));

describe("the reconciled book", () => {
  const b = plain.book;
  it("works out the numbers from the records", () => {
    expect(b.commit).toBe(350800);
    expect(b.bestCase).toBe(1051000);
    expect(b.pipeline).toBe(3428400);
    expect(b.atRisk).toBe(1087000);
    expect(b.coverage).toMatchObject({ pipeline: 1636600, quota: 1200000, ratio: 1.36 });
    expect(b.arr).toEqual({ approved: null, finance: 270000, sales: 335000, value: null });
    expect(b.gaps.map((g) => [g.topic, g.owner])).toEqual([["bluefin-usage", "Ines Iqbal"]]);
  });
  it("moves deals by evidence: Orbitline slips to Q4, Alder & Pike drops to Best case, Tessaro counts year 1", () => {
    const d = (id: string) => b.deals.find((x) => x.opp.id === id)!;
    expect([d("OPP-101").category, d("OPP-101").close]).toEqual(["Pipeline", "2025-11-15"]);
    expect(d("OPP-102").category).toBe("Best case");
    expect([d("OPP-108").value, d("OPP-108").usd]).toEqual([240000, 280800]);
    expect(b.deals.filter((x) => x.dupOf).map((x) => x.opp.id)).toEqual(["OPP-106", "OPP-107"]);
  });
});

describe("offline answers to every persona question", () => {
  it("has 4 questions per persona, each tagged with traps, plus the 4 I don't know cases", () => {
    for (const r of ROLES) expect(forPersona(r), r).toHaveLength(4);
    expect(ABSTAIN_CASES.map((q) => q.text)).toEqual(["Will Bluefin renew?", "What is Competitor X's price?", "What is next year's EMEA quota?", "What is new ARR this quarter?"]);
    expect(QUESTIONS.filter((q) => q.persona !== "any").every((q) => q.traps.length > 0)).toBe(true);
  });
  it("every grounded line cites a passage, with words that are in it", () => {
    for (const x of [plain, learned]) for (const q of QUESTIONS) {
      const a = answer(x, q.id, "grounded");
      expect(a.lines.length, q.id).toBeGreaterThan(0);
      expect(validCites(x.kb, a), q.id).toBe(true);
    }
  });
  it("grounded answers are right or say I don't know; CRM-only answers are mostly wrong", () => {
    const g = (x: typeof plain, m: "generic" | "grounded") => QUESTIONS.map((q) => grade(q, answer(x, q.id, m)));
    const count = (gs: string[], v: string) => gs.filter((k) => k === v).length;
    const generic = g(plain, "generic"), context = g(plain, "grounded"), after = g(learned, "grounded");
    expect(count(generic, "correct")).toBeLessThanOrEqual(2);
    expect(count(context, "wrong")).toBe(0);
    expect(count(context, "correct")).toBe(22);
    expect(count(after, "correct")).toBe(24);
  });
  it("the ARR rule changes the answer: two numbers before, one number after", () => {
    const before = answer(plain, "ab-4", "grounded"), after = answer(learned, "ab-4", "grounded");
    expect(before.claims.number).toBeNull();
    expect(before.abstentions.map((a) => [a.topic, a.owner])).toEqual([["arr-definition", "Lea Moreau"]]);
    expect(before.lines[0].text).toMatch(/\$270,000.*\$335,000/);
    expect(after.claims.number).toBe(270000);
    expect(after.lines[0].cites.some((c) => c.passage === "glossary:rule:R1")).toBe(true);
    const sales = makeCtx(kb, [{ ...ARR, value: "sales", text: "ARR means the sales slide definition." }]);
    expect(approvedArr(DATA, sales.rules)).toBe("sales");
    expect(answer(sales, "ab-4", "grounded").claims.number).toBe(335000);
    expect(answer(learned, "cro-1", "grounded").claims.number).toBe(620800);
    expect(answer(sales, "cro-1", "grounded").claims.number).toBe(685800);
  });
});

describe("the I don't know cases", () => {
  it("each abstains, says what is missing and names the owner; generic AI guesses", () => {
    const owners = { "ab-1": "Ines Iqbal", "ab-2": "Gia Gold", "ab-3": "Rae Lind", "ab-4": "Lea Moreau" } as Record<string, string>;
    for (const q of ABSTAIN_CASES) {
      const a = answer(plain, q.id, "grounded");
      expect(a.abstentions, q.id).toHaveLength(1);
      expect(a.abstentions[0].owner, q.id).toBe(owners[q.id]);
      expect(a.abstentions[0].missing.length, q.id).toBeGreaterThan(10);
      expect(a.lines.some((l) => l.kind === "abstain"), q.id).toBe(true);
      expect(answer(plain, q.id, "generic").abstentions, q.id).toHaveLength(0);
    }
  });
  it("answers once the data exists: a 2026 EMEA quota, or Bluefin usage that never stopped", () => {
    const d: RevenueData = structuredClone(DATA);
    Object.assign(d.quotas.find((q) => q.period === "2026")!, { amount: 1500000, scope: "EMEA" });
    const weeks = ["2025-09-01", "2025-09-08", "2025-09-15", "2025-09-22"];
    for (const w of weeks) d.usage.push({ accountId: "acc-bluefin", week: w, wau: 450, sso: 1890, mfa: 279, accessReviews: 11 });
    const x = makeCtx(buildRevenueKB(d));
    expect(answer(x, "ab-3", "grounded").abstentions).toHaveLength(0);
    expect(answer(x, "ab-3", "grounded").lines[0].text).toContain("$1,500,000");
    expect(answer(x, "ab-1", "grounded").abstentions).toHaveLength(0);
    expect(buildBook(x.kb).gaps).toHaveLength(0);
  });
});

describe("the Step 6 checker", () => {
  for (const s of SKILLS) {
    it(`${s.name}: grounded scores at least 9/10 and generic at most 3/10, before and after learning`, () => {
      for (const [x, rules] of [[plain, []], [learned, [ARR]]] as const) {
        const g = score(x.kb, [...rules], runSkill(x, s.id, "generic")), d = score(x.kb, [...rules], runSkill(x, s.id, "grounded"));
        expect(d.score, `${s.id} grounded: ${d.results.filter((r) => !r.pass).map((r) => r.why).join(" | ")}`).toBeGreaterThanOrEqual(9);
        expect(g.score, `${s.id} generic`).toBeLessThanOrEqual(3);
        expect(d.results).toHaveLength(10);
      }
    });
  }
  it("scores from the claims, not the label: break one fact and that check fails", () => {
    const a = runSkill(plain, "forecast-prep", "grounded");
    const bent = { ...a, claims: { ...a.claims, close: { ...a.claims.close, "OPP-101": "2025-09-30" }, flags: { ...a.claims.flags, discount: [] } }, lines: [...a.lines, { ...a.lines[0], cites: [] }] };
    const r = score(plain.kb, [], bent).results;
    expect(r.filter((k) => !k.pass).map((k) => k.id)).toEqual([5, 6, 9]);
  });
});

describe("roles", () => {
  const brief = runSkill(makeCtx(kb, [], VIEWERS.rep), "deal-risk", "grounded");
  it("a rep sees only their own deals", () => {
    const v = viewFor(kb, brief, VIEWERS.rep);
    const owners = v.lines.flatMap((l) => l.opps ?? []).map((id) => DATA.opportunities.find((o) => o.id === id)!.ownerId);
    expect(v.hidden).toBeGreaterThan(0);
    expect(new Set(owners)).toEqual(new Set(["u-alex"]));
    expect(v.abstentions.map((a) => a.topic)).not.toContain("bluefin-usage");
  });
  it("Finance and the deal owner see discount detail; a manager sees that it is above approval", () => {
    const a = answer(plain, "mgr-1", "grounded");
    const fin = viewFor(kb, a, VIEWERS.finance), mgr = viewFor(kb, a, VIEWERS.manager), rep = viewFor(kb, a, VIEWERS.rep);
    expect(fin.lines.some((l) => l.text.includes("32%"))).toBe(true);
    expect(rep.lines.some((l) => l.text.includes("32%"))).toBe(true);
    expect(mgr.lines.some((l) => l.text.includes("32%"))).toBe(false);
    expect(mgr.redacted).toBeGreaterThan(0);
  });
  it("a rep asking about another rep's deal gets a polite refusal", () => {
    const a = ask(makeCtx(kb, [], VIEWERS.rep), "What changed in Meridian this week?", "grounded");
    expect(a.refused).toBe(true);
    expect(a.lines[0].text).toMatch(/Sorry, I can't share deals for Meridian Health Partners/);
    expect(a.lines[0].text).toContain("Cam Costa");
    expect(ask(makeCtx(kb, [], VIEWERS.manager), "What changed in Meridian this week?", "grounded").refused).toBeFalsy();
  });
});

describe("surfaces", () => {
  const a = runSkill(plain, "forecast-prep", "grounded"), v = viewFor(kb, a, VIEWERS.finance);
  it("keep every citation and every I don't know, on every surface", () => {
    for (const s of SURFACES) {
      const sf = toSurface(a, v, s.id, SOURCES);
      expect(sf.items.length, s.id).toBeGreaterThan(0);
      expect(sf.items.every((i) => i.cites.length > 0), s.id).toBe(true);
      expect(sf.abstentions.map((x) => x.topic).sort(), s.id).toEqual(["arr-definition", "bluefin-usage"]);
      expect(JSON.stringify(sf), s.id).not.toMatch(/[—–]/);
    }
  });
  it("fit each surface's length", () => {
    const slack = toSurface(a, v, "slack", SOURCES), email = toSurface(a, v, "email", SOURCES), mobile = toSurface(a, v, "mobile", SOURCES), voice = toSurface(a, v, "voice", SOURCES);
    expect(slack.items.length + slack.abstentions.length).toBeGreaterThanOrEqual(3);
    expect(slack.items.length + slack.abstentions.length).toBeLessThanOrEqual(5);
    expect(slack.chips.length).toBeGreaterThan(0);
    expect(email.items).toHaveLength(3);
    expect(email.subject!.length).toBeLessThanOrEqual(90);
    expect(email.footer!.length).toBeGreaterThan(5);
    expect(mobile.items).toHaveLength(3);
    expect(mobile.push!.body.length).toBeLessThanOrEqual(110);
    expect(voice.seconds).toBeLessThanOrEqual(35);
    expect(voice.script).toContain("I'm not sure");
  });
});

describe("routing, learning and the week diff", () => {
  it("routes typed questions to the closest rule and picks up account names", () => {
    expect(route("Do we have 3x coverage?").q?.id).toBe("ops-2");
    expect(route("What changed since last week's submission?").q?.id).toBe("mgr-4");
    expect(route("What is new ARR this quarter (finance definition)?").q?.id).toBe("fin-1");
    expect(route("is our pipeline real after dedup").q?.id).toBe("ops-1");
    expect(route("what's the weather").q).toBeNull();
    expect(accountIn("Draft my follow-up for Halcyon Online")).toBe("acc-halcyon-online");
    expect(accountIn("Draft my follow-up for Juniper")).toBe("acc-juniper");
    const typed = ask(plain, "what is the weather", "grounded");
    expect(typed.abstentions).toHaveLength(1);
    expect(validCites(plain.kb, typed)).toBe(true);
  });
  it("turns a hint into a rule only when it can tell what the hint means", () => {
    expect(proposeFromHint(kb, HINTS[0])).toMatchObject({ value: "finance", owner: "Lea Moreau" });
    expect(proposeFromHint(kb, HINTS[1])).toMatchObject({ value: "finance" });
    expect(proposeFromHint(kb, HINTS[2])).toMatchObject({ value: "sales" });
    expect(proposeFromHint(kb, "this answer is bad")).toBeNull();
    expect(ARR).toMatchObject({ id: "R1", key: "arr", value: "finance", approvedBy: "Lea Moreau (Finance)" });
  });
  it("explains Cam's pipeline jump with the two duplicates, and flags Mo's unexplained override", () => {
    const w = weekDiff(kb, plain.book);
    const cam = w.submissions.find((s) => s.id === "FC-0924-cam")!;
    expect(cam.changes).toEqual([{ field: "pipeline", from: 450000, to: 1050000 }]);
    expect(cam.explainedBy.map((e) => [e.opp.id, e.dupOf])).toEqual([["OPP-106", "OPP-105"], ["OPP-107", "OPP-105"]]);
    expect(w.submissions.find((s) => s.id === "FC-0924-mo-alex")!.unexplained).toBe(true);
    expect(w.crm.map((e) => `${e.opp.id} ${e.change.field}`)).toEqual(["OPP-101 Stage", "OPP-101 Discount", "OPP-106 Created", "OPP-107 Created"]);
  });
});

describe("the metrics panel", () => {
  it("is computed: accuracy climbs, all traps caught, every line cited", () => {
    const before = evaluate(kb, [], SOURCES), after = evaluate(kb, [ARR], SOURCES);
    expect(before.stages.schema.accuracy).toBeLessThan(0.1);
    expect(before.stages.context.accuracy).toBeGreaterThan(before.stages.schema.accuracy);
    expect(before.stages.learning).toBeNull();
    expect(after.stages.learning!.accuracy).toBeGreaterThan(after.stages.context.accuracy);
    expect(after.stages.learning!.accuracy).toBe(1);
    expect(before.traps).toEqual({ caught: 10, total: 10 });
    expect(before.forecast).toMatchObject({ crm: 1297000, reconciled: 350800, delta: 946200 });
    expect(before.citations.pct).toBe(1);
    expect(before.abstentions).toEqual({ correct: 4, total: 4, answeredAfterRule: 0 });
    expect(after.abstentions).toEqual({ correct: 3, total: 3, answeredAfterRule: 1 });
    expect(before.tokens.grounded).toBeLessThan(before.tokens.naive);
    expect(before.oldest).toEqual({ source: "Sales playbook", days: 85 });
    expect(before.skills.every((s) => s.grounded >= 9 && s.generic <= 3)).toBe(true);
  });
});

describe("the Live AI route", () => {
  it("is off without an AI key, so the page stays on the offline answers", async () => {
    const { POST } = await import("@/app/api/revenue-demo/live/route");
    const res = await POST(new Request("http://x/api/revenue-demo/live", { method: "POST", body: JSON.stringify({ kind: "skill", id: "qbr", role: "cro", rules: [] }) }));
    expect(res.status).toBe(503);
  });
});
