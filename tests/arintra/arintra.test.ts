import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contextCode, genericCode, mdm } from "@/lib/demos/arintra/coder";
import { deidAll, deidText, newContext } from "@/lib/demos/arintra/deid";
import { routeAll } from "@/lib/demos/arintra/gate";
import { LAKEVIEW_DIR, loadLakeview } from "@/lib/demos/arintra/load";
import { ADDENDUM, DOS, buildModel } from "@/lib/demos/arintra/model";
import { PRIORITY, pipeline } from "@/lib/demos/arintra/pipeline";
import { A_STEPS, STEP_SCENES, beats, scenesOf } from "@/lib/demos/arintra/script";
import { ruleFor } from "@/lib/demos/arintra/versions";

const raw = loadLakeview();
const m = buildModel(raw);
const IDS = ["Ravi Kumar", "03/14/1961", "LRH-00482913", "(555) 201-4478", "1427 Birchwood Lane", "SHP-7731-0094", "11/04/2026", "Meera Rao", "Anita"];

describe("de-identification (Step 2)", () => {
  it("removes every identifier from Ravi's note, with the relative's name only after the second pass is approved", () => {
    const n = m.deid.note;
    for (const id of IDS) expect(n.cleanApproved, id).not.toContain(id);
    expect(n.clean).toContain("Anita");
    expect(n.spans.filter((s) => s.pass === 2).map((s) => s.text)).toEqual(["Anita"]);
    expect(n.cleanApproved).toContain("2026-11 (month kept for code-set version)");
    expect(n.cleanApproved).toContain("[DATE: 7 days before visit]");
    expect(n.cleanApproved).toContain("[CLINICIAN-A]");
  });
  it("counts identifiers by type across all sources, and none in the policy sources", () => {
    const d = deidAll(raw);
    expect(d.total).toBe(Object.values(d.byType).reduce((a, b) => a + (b ?? 0), 0));
    expect(d.bySource.payer).toBe(0);
    expect(d.bySource.standards).toBe(0);
    expect(d.byType.MRN).toBeGreaterThan(5);
    for (const r of [...d.rows.work, ...d.rows.claims]) expect(JSON.stringify(r)).not.toMatch(/Ravi Kumar|Linda Ortiz|SHP-\d{4}-\d{4}|LRH-\d{8}/);
  });
  it("gives every clinician one stable code", () => {
    const c = newContext(raw);
    deidText("Provider: Dr. Meera Rao, MD. Seen by Dr. Meera Rao.", c);
    expect([...c.clinicians.values()]).toEqual(["[CLINICIAN-A]"]);
  });
});

describe("knowledge (Step 3)", () => {
  const p = pipeline(raw);
  it("links every pattern to rows that exist in the sources", () => {
    const ids = new Set([...raw.claims.map((c) => c.claim), ...raw.workLog.map((r) => r.id), ...raw.appeals.map((a) => a.id), ...raw.cdi.map((c) => c.id), ...raw.audits.map((a) => a.id), ...raw.cms.ncci.map((n) => n.id), raw.cms.lcd.id]);
    for (const c of p.cards) for (const e of c.evidence) if (!/^(Summit|Policy|PN-)/.test(e.id)) expect(ids.has(e.id), `${c.key}: ${e.id}`).toBe(true);
  });
  it("counts the -25 denials, the untyped heart failure notes and the downgrades from the data", () => {
    const s25 = p.cards.find((c) => c.key === "summit-25")!;
    expect(s25.evidence.filter((e) => e.id.startsWith("CLM")).length).toBe(raw.claims.filter((c, i) => c.carc === "CO-4" && raw.claims.findIndex((x) => x.claim === c.claim) === i).length);
    expect(p.cards.find((c) => c.key === "meera-hf-query")!.versions[0].text).toMatch(/7 of 9 past notes/);
    expect(p.cards.find((c) => c.key === "em-downgrade")!.versions[0].text).toMatch(/5 edits/);
  });
  it("settles the -25 conflict by the priority order, and rejects the upcoding pattern", () => {
    expect(PRIORITY[0]).toBe("Payer contract");
    expect(p.conflict.winner).toBe("summit-25");
    expect(p.cards.find((c) => c.key === "hospital-25")!.status).toBe("Retired");
    expect(p.cards.find((c) => c.key === "upcode-dm")!.status).toBe("Rejected");
    expect(p.cards.filter((c) => c.status === "Live")).toHaveLength(9);
  });
});

describe("updates (Step 4)", () => {
  it("codes each chart with the rule version in force on its date of service", () => {
    const c = m.cards.find((x) => x.key === "summit-25")!;
    expect(ruleFor(c, "2026-11-04")!.v).toBe("v1.1");
    expect(ruleFor(c, "12/02/2026")!.v).toBe("v2");
    expect(ruleFor(c, "2025-01-01")).toBeNull();
    expect(m.cards.find((x) => x.key === "meera-hf-query")!.versions.map((v) => v.v)).toEqual(["v1", "v2", "v3"]);
  });
  it("finds the impact of the Summit bulletin: past charts stay, one queued chart moves to the new rule", () => {
    const b = m.impacts.find((i) => i.id === "B")!;
    expect(b.newVersion).toEqual(["CH-2203"]);
    expect(b.oldVersion).toContain("CH-2200");
    expect(b.past).toBeGreaterThan(0);
  });
});

describe("coding Ravi's visit (Step 5)", () => {
  it("generic AI: 99214, -25 unchecked, unspecified heart failure and skin codes, with denial risks citing past denials", () => {
    const g = genericCode(m.note, m.cards);
    expect(g.map((c) => c.code)).toEqual(expect.arrayContaining(["99214", "-25", "11400", "I50.9", "D22.9"]));
    const risks = g.filter((c) => c.flag?.level === "risk");
    expect(risks.length).toBeGreaterThanOrEqual(3);
    expect(risks.find((c) => c.code === "-25")!.flag!.evidence.every((e) => e.startsWith("CLM-"))).toBe(true);
  });
  it("with context: MDM moderate, -25 supported, LT, D22.62, E11.22 and N18.31, and a query instead of a heart failure guess", () => {
    expect(mdm(m.note)).toMatchObject({ chronic: 2, rx: true, level: "99214" });
    const c = contextCode(m.note, m.cards, DOS);
    expect(c.map((x) => x.code)).toEqual(["99214", "-25", "11400", "LT", "D22.62", "E11.22", "N18.31", "Query"]);
    for (const x of c) { expect(x.sentence, x.code).not.toBe(""); expect(m.note).toContain(x.sentence); expect(x.cards.length, x.code).toBeGreaterThan(0); }
  });
  it("holds -25 when the note shows no separate problem", () => {
    const thin = m.note.replace(/The diabetes and kidney management above was a separate problem from the lesion and is documented separately\./, "");
    expect(contextCode(thin, m.cards, DOS).find((x) => x.id === "c-25")!.flag?.level).toBe("risk");
  });
  it("codes heart failure only after the doctor's answer", () => {
    expect(contextCode(`${m.note}\n${ADDENDUM}`, m.cards, DOS, { addendum: ADDENDUM }).find((x) => x.id === "c-hf")!.code).toBe("I50.32");
  });
});

describe("confidence gate and feedback (Steps 6 and 7)", () => {
  it("moves charts between auto-send and coder as the threshold moves; an open query always goes to a coder", () => {
    const lo = routeAll(m.queue, 0.5), hi = routeAll(m.queue, 0.95);
    expect(lo.auto).toBeGreaterThan(hi.auto);
    for (const t of [0.5, 0.8, 0.95]) expect(routeAll(m.queue, t).rows.find((r) => r.chart.id === "CH-2200")!.to).toBe("coder");
  });
  it("de-identifies feedback and applies the guardrails", () => {
    for (const f of m.feedback.items) { expect(f.clean).not.toMatch(/Ravi Kumar|Helen Wu|Sam Okafor|Ben Carter|SHP-\d{4}|LRH-\d{8}|\d{2}\/\d{2}\/\d{4}/); expect(f.passes).toBe(true); }
    expect(m.feedback.guards.map((g) => g.outcome)).toEqual(["held", "blocked", "flagged"]);
    expect(m.replay.find((x) => x.id === "c-hf")!.code).toBe("I50.32");
  });
});

describe("the page's words", () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = path.join(dir, f); return statSync(p).isDirectory() ? files(p) : [p]; });
  const copy = [...files(LAKEVIEW_DIR), ...files(path.join(process.cwd(), "components/arintra-demo")), ...files(path.join(process.cwd(), "lib/demos/arintra"))].map((f) => readFileSync(f, "utf8")).join("\n");
  const captions = A_STEPS.flatMap((s) => [s.title, s.headline, ...s.does, ...scenesOf(s.n, m).map((x) => x.caption)]).join(" | ");
  it("has no long dashes, no performance percentages, and no other company's name", () => {
    expect(copy).not.toMatch(/[—–]/);
    expect(captions).not.toMatch(/\d\s*%|accuracy of|automation rate/i);
    expect(copy).not.toMatch(/\bArintra\b/);
  });
  it("plays 8 steps with scenes in the order the screens expect", () => {
    for (const s of A_STEPS) expect(scenesOf(s.n, m).map((x) => x.id)).toEqual(STEP_SCENES[s.n]);
    expect(A_STEPS.map((s) => s.n)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const b = beats(m), total = b.reduce((n, x) => n + x.ms, 0);
    expect(total).toBeGreaterThan(120_000);
    expect(total).toBeLessThan(300_000);
  });
});
