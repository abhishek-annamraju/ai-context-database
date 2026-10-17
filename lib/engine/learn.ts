/**
 * Step 8 - feedback and human-in-the-loop learning.
 *
 * A thumbs-down comes with a hint ("should be about 336 rows", "range 1,500-2,000").
 * We build 3-5 SQL variants by changing one piece of context at a time (add a
 * learnable rule, drop a fragment, switch a definition's scope), run them, keep
 * the one that matches the hint, and propose it as a learned_rule fragment (or a
 * new version / a branch of a definition). Links used in a right answer get
 * thicker, links used in a wrong one thinner.
 */
import { runReadOnly } from "../db";
import { loadPack } from "../content";
import type { Catalog } from "./catalog";
import { compile } from "./compile";
import { terms } from "./embed";
import type { Memory } from "./store";
import { RECOGNIZERS } from "./recognizers";
import type { Fragment, Link } from "./types";

export interface Hint { rows?: number; min?: number; max?: number; value?: number; text: string }

export function parseHint(text: string): Hint {
  const t = text.toLowerCase().replace(/(\d),(?=\d{3})/g, "$1");
  const h: Hint = { text };
  const rows = t.match(/(\d+)\s*(?:rows?|results?|lines?|wellbores?|wells?|rigs?|items?|groups?)\b/);
  if (rows) h.rows = Number(rows[1]);
  const rest = rows ? t.replace(rows[0], " ") : t;
  const range = rest.match(/(-?\d+(?:\.\d+)?)\s*(?:-|–|to|and)\s*(-?\d+(?:\.\d+)?)/);
  if (range) (h.min = Number(range[1])), (h.max = Number(range[2]));
  else if (!rows) {
    const v = rest.match(/-?\d+(?:\.\d+)?/);
    if (v) h.value = Number(v[0]);
  }
  return h;
}

/** Context that feedback can teach, when the documents never said it. */
interface Learnable { key: string; title: string; applies: RegExp; payloads: Record<string, unknown>[]; section: string; subject: string }

const STATIC_LEARNABLE: Learnable[] = [
  { key: "rule.depth_tolerance", title: "Compare converted depths with a tolerance", applies: /depth|td\b|planned/, payloads: [{ ft: 1 }, { ft: 10 }], section: "depth", subject: "daily_reports" },
  { key: "rule.distinct_report_days", title: "Count distinct report dates", applies: /days|reports? (filed|did)|longer than planned/, payloads: [{}], section: "reporting", subject: "daily_reports" },
  { key: "exception.duplicate_reports", title: "Dedupe daily reports on (rig, report date)", applies: /footage|feet|drilling hours|reports/, payloads: [{ keys: ["rig_id", "report_date"] }], section: "data_quality", subject: "daily_reports" },
  { key: "rule.report_day", title: "Report day starts at 06:00", applies: /day|q[1-4]|january|february|march|april|may|june|july|august|september/, payloads: [{ start_hour: 6 }], section: "reporting", subject: "events" },
];

/** Static learnables plus every concrete meaning the domain pack offers for an ambiguous term. */
export function learnables(domain = "drilling"): Learnable[] {
  const out = [...STATIC_LEARNABLE];
  for (const a of loadPack(domain).ambiguous_terms) {
    for (const o of a.options) {
      if (!o.concept || o.concept.scope) continue;
      const rec = RECOGNIZERS.find((r) => r.key === o.concept!.key);
      const words = [a.term, ...(rec?.triggers ?? [])].map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      const existing = out.find((l) => l.key === o.concept!.key);
      if (existing) {
        if (!existing.payloads.some((p) => JSON.stringify(p) === JSON.stringify(o.concept!.payload))) existing.payloads.push(o.concept.payload);
        continue;
      }
      out.push({ key: o.concept.key, title: `${a.term}: ${o.label}`, applies: new RegExp(words.join("|"), "i"), payloads: [o.concept.payload], section: rec?.section ?? "learned", subject: rec?.subject ?? "feedback" });
    }
  }
  return out;
}

export interface Variant {
  label: string;
  sql: string;
  change: { add?: { key: string; payload: Record<string, unknown> }; drop?: string; scope?: string };
  rows?: unknown[][];
  matches?: boolean;
  distance?: number;
  error?: string;
}

const fakeFrag = (key: string, payload: Record<string, unknown>): Fragment =>
  ({ id: `variant:${key}`, key, payload, status: "active", type: "learned_rule", scope: null, trust_grade: "B", source_id: "feedback", title: key } as unknown as Fragment);

export function buildVariants(question: string, litFrags: Fragment[], mem: Memory, cat: Catalog, persona: string | null): Variant[] {
  const t = question.toLowerCase();
  const out: Variant[] = [];
  const push = (label: string, frags: Fragment[], change: Variant["change"], p = persona) => {
    const c = compile(question, cat, { fragments: frags, resolutions: mem.resolutions, persona: p });
    if (c.kind === "sql" && !out.some((v) => v.sql === c.sql)) out.push({ label, sql: c.sql, change });
  };
  push("current context", litFrags, {});
  for (const l of learnables()) {
    if (!l.applies.test(t)) continue;
    for (const p of l.payloads) {
      if (litFrags.some((f) => f.key === l.key && JSON.stringify(f.payload) === JSON.stringify(p))) continue;
      push(`add: ${l.title}${Object.keys(p).length ? ` ${JSON.stringify(p)}` : ""}`, [...litFrags.filter((f) => f.key !== l.key), fakeFrag(l.key, p)], { add: { key: l.key, payload: p } });
    }
  }
  for (const f of litFrags) if (f.key) push(`drop: ${f.title}`, litFrags.filter((g) => g.key !== f.key), { drop: f.key });
  const scopes = [...new Set(litFrags.filter((f) => f.scope).map((f) => f.scope!))];
  for (const s of scopes) push(`use the ${s} definition`, litFrags, { scope: s }, s === "finance" ? "finance_analyst" : "ops_manager");
  return out.slice(0, 8);
}

function distance(rows: unknown[][], h: Hint): number {
  let d = 0;
  if (h.rows !== undefined) d += Math.abs(rows.length - h.rows) / Math.max(1, h.rows);
  const nums = rows.flat().filter((v): v is number => typeof v === "number");
  if (h.min !== undefined && h.max !== undefined) {
    if (!nums.length) return Infinity;
    const lo = h.min - Math.abs(h.min) * 0.01, hi = h.max + Math.abs(h.max) * 0.01;
    d += nums.filter((n) => n < lo || n > hi).length / nums.length;
    // a range is only informative if the answer spans it, not just sits inside it
    d += (Math.abs(Math.min(...nums) - h.min) + Math.abs(Math.max(...nums) - h.max)) / Math.max(1e-9, Math.abs(h.max - h.min) || Math.abs(h.max) || 1) / 10;
  }
  if (h.value !== undefined) {
    if (!nums.length) return Infinity;
    d += Math.min(...nums.map((n) => Math.abs(n - h.value!) / Math.max(1e-9, Math.abs(h.value!))));
  }
  return d;
}

export const matchesHint = (rows: unknown[][], h: Hint) => distance(rows, h) <= (h.value !== undefined ? 0.02 : 0.001);

export async function scoreVariants(variants: Variant[], hint: Hint): Promise<Variant[]> {
  for (const v of variants) {
    try {
      v.rows = (await runReadOnly(v.sql)).rows;
      v.distance = distance(v.rows, hint);
      v.matches = matchesHint(v.rows, hint);
    } catch (e) {
      v.error = (e as Error).message;
      v.distance = Infinity;
      v.matches = false;
    }
  }
  return variants;
}

export interface Proposal {
  kind: "learned_rule" | "update" | "branch" | "none";
  variant: Variant | null;
  fragment: Fragment | null;
  links: Link[];
  relativeChange: number | null;
  explanation: string;
}

function mainNumber(rows: unknown[][] | undefined): number | null {
  const n = rows?.flat().find((v): v is number => typeof v === "number");
  return n ?? null;
}

/** Decide what to store from the best variant. */
export function propose(question: string, variants: Variant[], mem: Memory, persona: string | null, wsPrefix: string): Proposal {
  const current = variants[0];
  const best = variants.filter((v) => v.matches && v !== current).sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0))[0] ?? null;
  if (!best) return { kind: "none", variant: null, fragment: null, links: [], relativeChange: null, explanation: "No variant matched the hint. The question stays flagged for a human." };
  const a = mainNumber(current.rows), b = mainNumber(best.rows);
  const rel = a !== null && b !== null && a !== 0 ? Math.abs(b - a) / Math.abs(a) : null;
  const conceptKey = best.change.add?.key ?? best.change.drop ?? null;
  const conceptTriggers = RECOGNIZERS.find((r) => r.key === conceptKey)?.triggers ?? [];
  const questionTerms = terms(question).filter((w) => !w.includes(" ") && w.length > 3 && !/\d/.test(w));
  const triggers = [...new Set([...conceptTriggers, ...questionTerms])].slice(0, 12);
  const now = new Date().toISOString().slice(0, 10);
  const base = {
    section: "learned", subject: "feedback", owner: "Feedback (pending review)", trust_grade: "B" as const, confidence: 0.7,
    valid_from: now, valid_to: null, version: 1, status: "pending" as const, established: 0.2, fresh: 0.8, tier: "on_probation" as const,
    use_count: 0, last_used_at: null, use_lean: true, source_span: null, scope: null as string | null,
  };
  const slug = (s: string) => s.replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 40);

  if (best.change.scope) {
    // A definition gives a very different answer for this team: branch it with its own scope.
    const def = mem.fragments.find((f) => f.scope === best.change.scope && f.key);
    const scope = persona ?? best.change.scope;
    const f: Fragment = {
      ...base, id: `${wsPrefix}:branch:${slug(def?.key ?? "def")}:${slug(scope)}`, type: def?.type ?? "definition", key: def?.key ?? null,
      section: def?.section ?? "learned", subject: def?.subject ?? "feedback", scope,
      title: `${def?.title.replace(/ \(.*\)$/, "") ?? "Definition"} — ${scope.replace(/_/g, " ")}`,
      original_text: `Branch created from feedback on "${question}" (hint: ${best.label}). Applies to ${scope}.`,
      lean_text: `${def?.title ?? "Definition"} for ${scope}: ${JSON.stringify({ ...(def?.payload ?? {}), triggers: undefined })}`,
      payload: { ...(def?.payload ?? {}), branch: true, related_keys: def?.key ? [def.key] : [], triggers }, source_id: "feedback",
    };
    return { kind: "branch", variant: best, fragment: f, links: def ? [{ src: f.id, dst: def.id, kind: "branch_of", strength: 0.6 }] : [], relativeChange: rel, explanation: `Big mismatch (${rel === null ? "n/a" : Math.round(rel * 100) + "%"}): the ${best.change.scope} definition fits this team, so it branches instead of overwriting.` };
  }
  if (best.change.add) {
    const l = learnables().find((x) => x.key === best.change.add!.key)!;
    const existing = mem.fragments.find((f) => f.type === "learned_rule" && f.key === l.key);
    const small = rel !== null && rel < 0.15;
    const f: Fragment = {
      ...base, id: existing?.id ?? `${wsPrefix}:learned:${slug(l.key)}`, type: "learned_rule", key: l.key, section: l.section, subject: l.subject,
      title: `Learned: ${l.title}`, version: existing ? existing.version + 1 : 1,
      original_text: `From feedback on "${question}": expected ${best.label.replace(/^add: /, "")}. Hint: ${variants.length ? "" : ""}`.trim(),
      lean_text: `${l.title}${Object.keys(best.change.add.payload).length ? ` ${JSON.stringify(best.change.add.payload)}` : ""}.`,
      payload: { ...best.change.add.payload, triggers, related_keys: [l.key], learned_from: question },
      source_id: "feedback",
    };
    return {
      kind: existing ? "update" : "learned_rule", variant: best, fragment: f, links: [], relativeChange: rel,
      explanation: existing
        ? `${small ? "Small" : "A"} change to an existing learned rule: stored as version ${f.version}.`
        : `The variant "${best.label}" matches the hint. Saved as a learned rule once you approve it.`,
    };
  }
  if (best.change.drop) {
    const f: Fragment = {
      ...base, id: `${wsPrefix}:learned:suppress-${slug(best.change.drop)}-${slug(triggers.join("-"))}`, type: "learned_rule", key: "learned.suppress",
      section: "learned", subject: "feedback", title: `Learned: don't apply ${best.change.drop} to questions like this`,
      original_text: `From feedback on "${question}": the answer matched once ${best.change.drop} was left out.`,
      lean_text: `Skip ${best.change.drop} for: ${triggers.join(", ")}.`,
      payload: { suppress: best.change.drop, triggers, related_keys: [best.change.drop], learned_from: question }, source_id: "feedback",
    };
    return { kind: "learned_rule", variant: best, fragment: f, links: [], relativeChange: rel, explanation: `Leaving out ${best.change.drop} matches the hint; proposed as an exception.` };
  }
  return { kind: "none", variant: best, fragment: null, links: [], relativeChange: rel, explanation: "The current answer already matches the hint." };
}
