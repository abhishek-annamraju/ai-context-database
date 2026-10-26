import { describe, expect, it } from "vitest";
import { DATA, SOURCES } from "@/lib/demos/revenue/data";
import { buildRevenueKB, cite, pid } from "@/lib/demos/revenue/kb";
import { rateFor, toUsd } from "@/lib/demos/revenue/rules";
import { validate } from "@/lib/demos/revenue/schema";
import { DETECTORS, TRAPS, TRAP_IDS, detectAll, duplicateGroups, type TrapId } from "@/lib/demos/revenue/traps";
import type { RevenueData } from "@/lib/demos/revenue/types";

const kb = buildRevenueKB(DATA);
const clone = (): RevenueData => structuredClone(DATA);
const opp = (d: RevenueData, id: string) => d.opportunities.find((o) => o.id === id)!;

describe("the Keyline Identity seed data", () => {
  it("has the 11 sources and the record counts the brief asks for", () => {
    expect(SOURCES.map((s) => s.id)).toEqual(["crm_opportunities", "crm_accounts", "call_transcripts", "email_threads", "slack_messages", "finance_billing", "contracts", "product_usage", "forecast_submissions", "playbook_rules", "glossary"]);
    expect(DATA.opportunities).toHaveLength(24);
    expect(DATA.accounts).toHaveLength(12);
    expect(DATA.calls).toHaveLength(10);
    expect(DATA.emails).toHaveLength(10);
    expect(DATA.slack).toHaveLength(25);
    expect(DATA.contracts).toHaveLength(6);
    expect(new Set(DATA.usage.map((u) => u.week)).size).toBe(12);
    expect(new Set(DATA.submissions.map((s) => s.week)).size).toBe(2);
    expect(DATA.glossary.map((g) => g.key)).toEqual(["arr", "bookings", "tcv", "commit", "churn"]);
    expect(new Set(DATA.slack.map((m) => m.channel))).toEqual(new Set(["#deals", "#forecast", "#cs-escalations"]));
    expect(DATA.asOf).toBe("2025-09-24");
  });
  it("passes the zod schemas and the cross-record checks, and a broken record fails them", () => {
    expect(() => validate(DATA)).not.toThrow();
    const bad = clone();
    opp(bad, "OPP-101").accountId = "acc-nowhere";
    expect(() => validate(bad)).toThrow(/Seed data problems/);
  });
  it("cites only words that are really in a passage", () => {
    expect(cite(kb, pid("crm_opportunities", "OPP-101"), "Close date 2025-09-30.").date).toBe("2025-09-22");
    expect(() => cite(kb, pid("crm_opportunities", "OPP-101"), "Close date 2025-12-31.")).toThrow(/Quote not in/);
  });
});

describe("the PII scrubber runs on every text source", () => {
  const texts = kb.passages.filter((p) => ["email_threads", "call_transcripts", "slack_messages"].includes(p.source));
  it("removes addresses, phone numbers, initials and handles before anything reads them", () => {
    expect(kb.pii.total).toBeGreaterThanOrEqual(20);
    for (const s of ["email_threads", "call_transcripts", "slack_messages"] as const) expect(kb.pii.bySource[s], s).toBeGreaterThan(0);
    for (const p of texts) {
      expect(p.text, p.id).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
      expect(p.text, p.id).not.toMatch(/\+\d[\d ]{8,}/);
      expect(p.text, p.id).not.toMatch(/(^|\s)@[a-z][\w.]+/);
    }
    expect(texts.find((p) => p.id === "call_transcripts:CALL-04@00:06:00")!.text).not.toContain("R. Okafor");
  });
  it("keeps the business words a citation needs", () => {
    expect(kb.byId.get("call_transcripts:CALL-01@00:04:45")!.text).toContain("cannot sign anything before November 15");
  });
});

describe("dated FX and de-duplication", () => {
  it("converts with the latest rate on or before the date", () => {
    expect(toUsd(DATA, 400000, "EUR", "2025-09-24")).toMatchObject({ usd: 468000, rate: { id: "FX-EUR-0923" } });
    expect(toUsd(DATA, 400000, "EUR", "2025-09-10")).toMatchObject({ usd: 464400, rate: { id: "FX-EUR-0901" } });
    expect(toUsd(DATA, 26460000, "INR", "2025-09-24").usd).toBe(300000);
    expect(rateFor(DATA, "USD", "2025-09-24")).toBeNull();
    expect(() => toUsd(DATA, 1, "EUR", "2025-01-01")).toThrow(/No EUR rate/);
  });
  it("keeps the first direct record and drops the subsidiary and partner copies", () => {
    const g = duplicateGroups(kb);
    expect(g).toHaveLength(1);
    expect(g[0].keep.id).toBe("OPP-105");
    expect(g[0].dups.map((x) => [x.opp.id, x.why])).toEqual([["OPP-106", "subsidiary duplicate"], ["OPP-107", "partner registration"]]);
  });
});

/** Each trap, removed from a copy of the data: its detector must go quiet. */
const REMOVE: Record<TrapId, (d: RevenueData) => void> = {
  T1: (d) => { opp(d, "OPP-101").closeDate = "2025-11-20"; },
  T2: (d) => { d.approvals.find((a) => a.id === "APR-0912")!.approvedPct = 32; },
  T3: (d) => { opp(d, "OPP-102").meddpicc.economicBuyer = "Owen Pryce, IT Director"; },
  T4: (d) => { opp(d, "OPP-106").amount = 120000; opp(d, "OPP-107").closeDate = "2025-12-20"; },
  T5: (d) => { const g = d.glossary.find((x) => x.key === "arr")!; g.status = "approved"; g.definitions[0].status = "approved"; g.definitions[1].status = "retired"; },
  T6: (d) => { const o = opp(d, "OPP-104"); o.nextStepUpdated = "2025-09-20"; o.meddpicc.champion = "Nadia Cole, IT Manager"; },
  T7: (d) => { for (const u of d.usage.filter((x) => x.accountId === "acc-juniper")) u.wau = 500; },
  T8: (d) => { for (const r of d.rollups) r.total += 1; },
  T9: (d) => { for (const s of d.submissions.filter((x) => x.week === "2025-09-24" && x.forRepId === "u-alex")) { s.commit = 897000; s.note = "Matches CRM."; } for (const s of d.submissions.filter((x) => x.week === "2025-09-24" && x.forRepId === "u-bri")) s.commit = 468000; },
  T10: (d) => { opp(d, "OPP-108").amount = 240000; },
};

describe("the 10 trap detectors", () => {
  const found = detectAll(kb);
  it("find all 10 traps, each with evidence from the sources the trap involves", () => {
    for (const t of TRAPS) {
      const f = found[t.id];
      expect(f.found, t.id).toBe(true);
      for (const i of f.items) {
        expect(i.cites.length, `${t.id} ${i.entity}`).toBeGreaterThanOrEqual(2);
        for (const c of i.cites) expect(kb.byId.get(c.passage)!.text, c.passage).toContain(c.quote.replace(/…$/, ""));
      }
      const used = new Set(f.items.flatMap((i) => i.cites.map((c) => c.source)));
      expect([...used].filter((s) => t.sources.includes(s)).length, t.id).toBeGreaterThanOrEqual(2);
    }
  });
  it("find exactly the planted cases", () => {
    const ents = Object.fromEntries(TRAP_IDS.map((id) => [id, found[id].items.map((i) => i.entity)]));
    expect(ents).toEqual({
      T1: ["OPP-101"], T2: ["OPP-101"], T3: ["OPP-102"], T4: ["OPP-106", "OPP-107"], T5: ["new-arr"], T6: ["OPP-104"],
      T7: ["acc-juniper"], T8: ["RPT-Q3-COMMIT", "RPT-Q3-BEST", "RPT-OPEN"], T9: ["u-alex", "u-bri"], T10: ["OPP-108"],
    });
    expect(found.T1.items[0].facts).toEqual({ crmClose: "2025-09-30", evidenceClose: "2025-11-15" });
    expect(found.T2.items[0].facts).toMatchObject({ quoted: 32, approved: 15, needs: "CFO" });
    expect(found.T5.items[0].facts).toEqual({ finance: 270000, sales: 335000 });
    expect(found.T6.items[0].facts).toMatchObject({ days: 47, championLeft: 1 });
    expect(found.T7.items[0].facts).toEqual({ drop: 38, renewalDays: 60 });
    expect(found.T9.items[0].facts).toMatchObject({ submitted: 1200000, crm: 897000, manager: 1050000, unexplained: 1 });
    expect(found.T10.items[0].facts).toMatchObject({ crm: 400000, current: 240000, year: 1 });
  });
  for (const id of TRAP_IDS) {
    it(`${id} goes quiet when its trap is removed, and the other nine still fire`, () => {
      const d = clone();
      REMOVE[id](d);
      const k = buildRevenueKB(d);
      expect(DETECTORS[id](k).found).toBe(false);
      const others = detectAll(k);
      for (const o of TRAP_IDS.filter((x) => x !== id)) expect(others[o].found, `${o} after removing ${id}`).toBe(true);
    });
  }
});
