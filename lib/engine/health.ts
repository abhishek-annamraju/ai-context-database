/**
 * Step 5 - context health check.
 *
 * Conflicts are checked by running both definitions on sample data and comparing
 * outputs. Also: stale, too short / too long, orphan fragments, tables with no
 * context at all ("here be dragons"), and low-confidence fragments for review.
 */
import { runReadOnly } from "../db";
import type { Catalog } from "./catalog";
import { compile } from "./compile";
import type { Memory } from "./store";
import { textOf, tokens, type Fragment } from "./types";

export interface HealthIssue {
  kind: "conflict" | "stale" | "too_short" | "too_long" | "orphan" | "dragons" | "low_confidence" | "pending_review";
  severity: "high" | "medium" | "low";
  title: string;
  detail: string;
  fragments: string[];
  fix: string;
  evidence?: { label: string; sql: string; value: unknown }[];
  conflictKey?: string;
}

export interface HealthReport { score: number; issues: HealthIssue[]; topFixes: HealthIssue[]; counts: Record<string, number> }

const PROBES: Record<string, string> = {
  "metric.cost_per_foot": "What was the cost per foot of wellbore W-001-MB?",
  "term.downtime": "How many hours of downtime did the fleet have in total?",
};
const PENALTY = { high: 12, medium: 5, low: 1.5 };

async function scalar(sql: string): Promise<unknown> {
  const r = await runReadOnly(sql);
  const v = r.rows[0]?.[0];
  return typeof v === "number" ? Math.round(v * 100) / 100 : v;
}

function catalogSql(f: Fragment): string | null {
  const expr = String(f.payload.expression ?? "").replace(/#.*$/, "").trim();
  const table = f.original_text.match(/table: (\w+)/)?.[1];
  if (!table || !/^(SUM|COUNT|AVG|MAX|MIN)\(/i.test(expr) || /WHERE/i.test(expr)) return null;
  return `SELECT ${expr} FROM ${table}`;
}

export async function checkConflicts(mem: Memory, cat: Catalog): Promise<HealthIssue[]> {
  const out: HealthIssue[] = [];
  const byId = new Map(mem.fragments.map((f) => [f.id, f]));
  const seen = new Set<string>();
  const conflictLinks = mem.links.filter((l) => l.kind === "conflicts_with" || l.kind === "defines");
  for (const l of conflictLinks) {
    const a = byId.get(l.src), b = byId.get(l.dst);
    if (!a || !b || a.status !== "active" || b.status !== "active") continue;
    const key = b.key ?? a.key ?? "";
    const probe = PROBES[key] ?? PROBES[a.key ?? ""];
    if (!probe) continue;
    const pair = [a.id, b.id].sort().join("|");
    if (seen.has(pair)) continue;
    seen.add(pair);
    const evidence: HealthIssue["evidence"] = [];
    for (const f of [a, b]) {
      let sql: string | null = null;
      if (f.payload.catalog) sql = catalogSql(f);
      else {
        const c = compile(probe, cat, { fragments: [f, ...mem.fragments.filter((g) => g.key !== f.key && g.status === "active")], resolutions: [], persona: null });
        sql = c.kind === "sql" ? c.sql : null;
      }
      if (sql) evidence.push({ label: `${f.title} [${f.source_id}, ${f.trust_grade}]`, sql, value: await scalar(sql).catch((e) => `error: ${e.message}`) });
    }
    if (evidence.length === 2 && evidence[0].value !== evidence[1].value) {
      const resolved = mem.resolutions.some((r) => r.key === key);
      out.push({
        kind: "conflict", severity: resolved ? "low" : "high", conflictKey: key,
        title: `${resolved ? "Resolved: " : ""}${a.title} vs ${b.title}`,
        detail: `On sample data they disagree: ${evidence[0].value} vs ${evidence[1].value} (${probe})`,
        fragments: [a.id, b.id], evidence,
        fix: resolved ? "Resolution in place." : a.trust_grade !== b.trust_grade && (a.payload.catalog || b.payload.catalog)
          ? `Prefer the higher-trust definition (${a.trust_grade < b.trust_grade ? a.title : b.title}) and retire the other.`
          : "Branch the definition by scope (e.g. Finance vs Ops) so each team gets its own.",
      });
    }
  }
  return out;
}

export async function healthCheck(mem: Memory, cat: Catalog, asOf = "2024-09-30"): Promise<HealthReport> {
  const issues: HealthIssue[] = await checkConflicts(mem, cat);
  const active = mem.fragments.filter((f) => f.status === "active");
  const linked = new Set(mem.links.flatMap((l) => [l.src, l.dst]));
  for (const f of active) {
    const words = textOf(f).split(/\s+/).length;
    if (words < 6) issues.push({ kind: "too_short", severity: "low", title: f.title, detail: `${words} words — may lose meaning out of context`, fragments: [f.id], fix: "Merge with a neighbour or expand." });
    if (tokens(textOf(f)) > 250) issues.push({ kind: "too_long", severity: "medium", title: f.title, detail: `${tokens(textOf(f))} tokens — expensive to send and hard to apply`, fragments: [f.id], fix: "Split into smaller fragments, or keep it out of prompts and look values up instead." });
    if (!linked.has(f.id)) issues.push({ kind: "orphan", severity: "low", title: f.title, detail: "No links to any other fragment — it can only be found directly", fragments: [f.id], fix: "Link it to the definition or table it applies to." });
    if (f.valid_from && Date.parse(asOf) - Date.parse(f.valid_from) > 365 * 86_400_000) issues.push({ kind: "stale", severity: "medium", title: f.title, detail: `Valid from ${f.valid_from}, over a year old`, fragments: [f.id], fix: "Ask the owner to confirm it still holds." });
    else if (f.fresh < 0.15 && f.use_count > 0) issues.push({ kind: "stale", severity: "low", title: f.title, detail: "Not used for a long time", fragments: [f.id], fix: "Let consolidation archive it, or confirm it." });
    if (f.confidence < 0.6) issues.push({ kind: "low_confidence", severity: "medium", title: f.title, detail: `Confidence ${f.confidence.toFixed(2)}, trust ${f.trust_grade} (${f.source_id})`, fragments: [f.id], fix: "Accept or reject it." });
  }
  for (const f of mem.fragments.filter((g) => g.status === "pending")) {
    issues.push({ kind: "pending_review", severity: "medium", title: f.title, detail: f.lean_text, fragments: [f.id], fix: "Approve or reject the learned rule." });
  }
  const covered = new Set(active.flatMap((f) => cat.tables.filter((t) => f.subject === t || textOf(f).includes(t))));
  for (const t of cat.tables.filter((t) => !covered.has(t))) {
    issues.push({ kind: "dragons", severity: "medium", title: `Here be dragons: ${t}`, detail: `No fragment explains ${t}. Answers about it rest on the schema alone.`, fragments: [], fix: `Find an owner for ${t} and capture its rules.` });
  }
  const order = { high: 0, medium: 1, low: 2 };
  issues.sort((a, b) => order[a.severity] - order[b.severity]);
  const penalty = issues.reduce((s, i) => s + PENALTY[i.severity], 0);
  const counts: Record<string, number> = {};
  for (const i of issues) counts[i.kind] = (counts[i.kind] ?? 0) + 1;
  return { score: Math.max(0, Math.round(100 - penalty)), issues, topFixes: issues.filter((i) => !i.title.startsWith("Resolved")).slice(0, 5), counts };
}
