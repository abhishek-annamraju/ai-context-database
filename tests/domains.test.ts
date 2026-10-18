/** NorthStar Lending and Keyline Identity: data, traps, extraction, compiler, ladder and services, against real Postgres. */
import { afterAll, describe, expect, it } from "vitest";
import { closePool, runReadOnly } from "@/lib/db";
import { loadPack, loadQuestions, loadRules } from "@/lib/content";
import { DOMAINS, mod } from "@/lib/domains";
import { answer } from "@/lib/engine/answer";
import { loadCatalog } from "@/lib/engine/catalog";
import { extractOffline } from "@/lib/engine/extract";
import { initIntent, pin, swipe } from "@/lib/engine/intent";
import { runLadder, rungsFor } from "@/lib/engine/ladder";
import { messinessReport } from "@/lib/engine/messiness";
import { route } from "@/lib/engine/router";
import { loadFragments, memoryFromExtraction } from "@/lib/engine/store";
import { evaluate, goldPredictor, sameResult } from "@/lib/eval";
import * as S from "@/lib/services";
import { newUser } from "./helpers";

afterAll(closePool);

const NEW = ["lending", "sales"] as const;
const docsOf = (d: string) => loadPack(d).documents.map((x) => x.id).filter((x) => x !== "metrics");

describe("registry", () => {
  it("has a module for every domain pack with documents", () => {
    for (const d of ["drilling", ...NEW]) {
      expect(DOMAINS[d].domain).toBe(d);
      expect(loadPack(d).documents.length).toBeGreaterThan(0);
    }
  });
  it("routes entities per domain", () => {
    expect(route("pull-through for branch B-03 and LO-104", "lending").entities.sort()).toEqual(["B-03", "LO-104"]);
    expect(route("deals for rep SR-130", "sales").entities).toEqual(["SR-130"]);
    expect(route("pull-through by branch", "lending").sections).toContain("pull_through");
  });
});

for (const domain of NEW) {
  describe(`${domain}: data and eval set`, () => {
    const schema = mod(domain).schema;
    it("gold SQL scores 100% and every answerable gold returns rows", async () => {
      const r = await evaluate(goldPredictor, loadQuestions(domain));
      expect(r.accuracy).toBe(1);
      expect(r.unanswerable_abstained).toBe(r.questions.filter((x) => !x.answerable).length);
    });
    it("the schema-only reference differs from gold exactly on questions that need a document", async () => {
      for (const qq of loadQuestions(domain).filter((x) => x.answerable)) {
        const same = sameResult((await runReadOnly(qq.naive_sql!, 8000, schema)).rows, (await runReadOnly(qq.gold_sql!, 8000, schema)).rows);
        expect(same, qq.id).toBe(qq.needs_docs.length === 0);
      }
    });
    it("every planted trap is present in the data", async () => {
      for (const t of loadRules(domain)) {
        const { rows } = await runReadOnly(t.detect_sql, 8000, schema);
        expect(rows.length, t.name).toBeGreaterThan(0);
        const v = rows[0][0];
        if (typeof v === "number") expect(v, t.name).toBeGreaterThan(0);
        else expect(v, t.name).not.toBeNull();
      }
    });
  });

  describe(`${domain}: extraction and compiler`, async () => {
    const cat = await loadCatalog(domain);
    const ex = extractOffline(docsOf(domain), { idPrefix: "t", domain });
    it("every recognizer fires on the documents, and nothing fires on an empty set", () => {
      for (const r of mod(domain).recognizers) expect(ex.fragments.some((f) => f.key === r.key), r.key).toBe(true);
      expect(extractOffline([], { idPrefix: "t", domain }).fragments).toEqual([]);
    });
    it("the two memos conflict on the same concept", () => {
      const key = mod(domain).ladder.resolution.key;
      const defs = ex.fragments.filter((f) => f.key === key);
      expect(defs.map((f) => f.scope).sort()).toHaveLength(2);
      expect(ex.links.some((l) => l.kind === "conflicts_with" && defs.some((d) => d.id === l.src))).toBe(true);
    });
    it("with every document and the conflict resolved, every question is answered correctly or refused", async () => {
      const mem = memoryFromExtraction(ex, [mod(domain).ladder.resolution]);
      const { judge } = await import("@/lib/eval");
      for (const qq of loadQuestions(domain)) {
        const a = await answer({ question: qq.question, memory: mem, catalog: cat, execute: false });
        expect((await judge(qq, { sql: a.status === "answered" ? a.sql : null })).correct, qq.id).toBe(true);
      }
    });
    it("abstains on the conflict until it is resolved", async () => {
      const mem = memoryFromExtraction(ex);
      const qq = mod(domain).probes[mod(domain).ladder.resolution.key];
      const a = await answer({ question: qq, memory: mem, catalog: cat, execute: false });
      expect(a.status).toBe("abstained");
      expect(a.abstain?.conflict?.options).toHaveLength(2);
    });
  });

  describe(`${domain}: messiness report finds the traps without reading them`, async () => {
    const issues = await messinessReport(loadPack(domain), await loadCatalog(domain));
    const checks = new Set(issues.map((i) => i.check));
    it("duplicates, unit mix, versioned rows, stale status, renamed value and a term clash", () => {
      for (const c of ["duplicates", "unit_mix", "versioned_rows", "stale_status", "renamed_value", "term_clash"]) expect(checks.has(c), c).toBe(true);
    });
  });

  describe(`${domain}: the accuracy ladder`, async () => {
    const res = await runLadder(await loadCatalog(domain));
    const acc = (name: string) => res.rungs.find((r) => r.name.startsWith(name))!.correct;
    const conflict = res.dip!.after;
    it("has the domain's rungs and a dip at the conflicting memo", () => {
      expect(res.rungs.map((r) => r.name)).toEqual(rungsFor(domain).map((r) => r.name));
      expect(acc(conflict)).toBeLessThan(acc(res.dip!.before));
      expect(acc("Conflict resolved")).toBeGreaterThan(acc(conflict));
    });
    it("climbs from schema only to every answerable question, never guessing", () => {
      expect(acc("+ Glossary")).toBeGreaterThan(acc("Schema only"));
      const last = res.rungs[res.rungs.length - 1];
      expect(last.correct).toBe(last.total);
      expect(res.rungs.every((r) => r.guessed_unanswerable === 0)).toBe(true);
    });
    it("corrections lift a thin context", () => {
      expect(res.learningExperiment.after).toBeGreaterThan(res.learningExperiment.before);
    });
  });
}

describe("services follow the industry chosen in Step 1", () => {
  it("a lending profile switches the workspace to NorthStar data, resets context and pins definitions", async () => {
    const uid = await newUser("member");
    await S.extractWorkspace(uid);
    expect((await S.contextView(uid)).domain).toBe("drilling");

    const pack = loadPack("lending");
    let st = initIntent(pack, []);
    st = swipe(pack, st, "l01", "yes");
    st = pin(pack, st, "pull-through", "over_locks");
    const r = await S.saveProfile(uid, st);
    expect(r.domain).toBe("lending");
    expect(r.reset).toBe(true);
    expect(r.pinned).toBe(1);
    const frags = await loadFragments(uid);
    expect(frags.map((f) => f.key)).toEqual(["term.pull_through"]);

    const src = await S.sourcesView(uid);
    expect(src.perSource.some((s) => s.source.uri === "postgres://northstar/applications")).toBe(true);
    expect((await S.messinessView(uid)).issues.some((i) => i.source === "rate_locks")).toBe(true);

    const a = await S.ask(uid, "What is the pull-through rate for Broker applications?", null);
    expect(a.status).toBe("answered");
    expect(a.sql).toContain("rate_locks");

    await S.extractWorkspace(uid);
    const ctx = await S.contextView(uid);
    expect(ctx.domain).toBe("lending");
    expect(ctx.fragments.some((f) => f.key === "rule.current_lock")).toBe(true);
    expect((await S.domainView(uid)).company).toBe("NorthStar Lending");
    expect((await S.healthView(uid)).issues.some((i) => i.kind === "conflict")).toBe(true);
  });
  it("ladders are stored per domain", async () => {
    const res = await S.recomputeLadder("sales");
    expect(res.domain).toBe("sales");
    expect((await S.latestLadder("sales"))?.domain).toBe("sales");
    expect((await S.latestLadder("drilling"))?.domain ?? "drilling").toBe("drilling");
  });
});
