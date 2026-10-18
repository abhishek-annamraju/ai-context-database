/**
 * Step 7 - answer, check, or say "I don't know".
 *
 * route -> retrieve -> SQL (Claude when configured, else the semantic compiler) ->
 * permission check -> execute read-only -> sanity checks. Abstains when the
 * compiler cannot ground the question, when lit fragments conflict without a
 * resolution, or when the answer would rest on assumptions with too little glow.
 */
import { z } from "zod";
import { runReadOnly } from "../db";
import { loadPack } from "../content";
import { claudeJson, llmAvailable } from "../ai/claude";
import { schemaDDL, type Catalog } from "./catalog";
import { compileFor, mod } from "../domains";
import type { Conflict } from "./compile";
import { terms } from "./embed";
import { retrieve, type Retrieval } from "./retrieve";
import { route, type Route } from "./router";
import type { Memory } from "./store";
import { textOf, type Fragment } from "./types";

export const GLOW_MIN = 0.6;

export interface Check { name: string; ok: boolean; detail: string }
export interface LitView { id: string; title: string; type: string; section: string; source: string; glow: number; hop: number; via: string | null; reasons: string[]; front: boolean; trust: string; scope: string | null }

export interface Answer {
  question: string;
  route: Route;
  lit: LitView[];
  totalGlow: number;
  tokensSent: number;
  tokensEverything: number;
  engine: "compiler" | "llm";
  status: "answered" | "abstained";
  sql: string | null;
  columns: string[];
  rows: unknown[][];
  checks: Check[];
  summary: string;
  assumptions: string[];
  used: string[];
  family: string;
  abstain?: { reason: string; did_you_mean: string[]; conflict?: Conflict };
  error?: string;
}

export interface AnswerInput {
  question: string;
  memory: Memory;
  catalog: Catalog;
  persona?: string | null;
  pinned?: Record<string, string>;
  userId?: string | null;
  useLLM?: boolean;
  textHits?: { id: string; rank: number }[];
  everythingTokens?: number;
  execute?: boolean;
}

const FORBIDDEN = /\b(insert|update|delete|drop|alter|create|grant|revoke|truncate|copy|vacuum|call|do|set|reset|listen|notify|pg_sleep|pg_read|lo_import|dblink)\b/i;

export function permissionCheck(sql: string, cat: Catalog): Check {
  const s = sql.trim().replace(/;\s*$/, "");
  if (s.includes(";")) return { name: "permission", ok: false, detail: "multiple statements" };
  if (!/^(select|with)\b/i.test(s)) return { name: "permission", ok: false, detail: "only SELECT queries are allowed" };
  const noStrings = s.replace(/'(?:[^']|'')*'/g, "''");
  if (FORBIDDEN.test(noStrings)) return { name: "permission", ok: false, detail: `forbidden keyword: ${noStrings.match(FORBIDDEN)![0]}` };
  const ctes = new Set([...noStrings.matchAll(/\b(\w+)\s+AS\s*\(/gi)].map((m) => m[1].toLowerCase()));
  const refs = [...noStrings.matchAll(/\b(?:from|join)\s+([a-z_][\w.]*)/gi)].map((m) => m[1].toLowerCase()).filter((r) => !ctes.has(r));
  const bad = refs.filter((r) => !cat.tables.includes(r.startsWith(`${cat.schema}.`) ? r.slice(cat.schema.length + 1) : r));
  if (bad.length) return { name: "permission", ok: false, detail: `not allowed: ${[...new Set(bad)].join(", ")}` };
  return { name: "permission", ok: true, detail: `read-only, tables: ${[...new Set(refs)].join(", ") || "-"}` };
}

export function sanityChecks(question: string, columns: string[], rows: unknown[][]): Check[] {
  const t = question.toLowerCase();
  const out: Check[] = [];
  const grouped = rows.length > 1;
  out.push({
    name: "row count",
    ok: rows.length > 0 && rows.length <= 500,
    detail: rows.length === 0 ? "no rows returned" : rows.length > 500 ? `${rows.length} rows is more than expected` : `${rows.length} row${rows.length === 1 ? "" : "s"}${grouped ? "" : " (single value)"}`,
  });
  const nums = rows.flatMap((r) => r.filter((v): v is number => typeof v === "number"));
  let ok = nums.every(Number.isFinite);
  let detail = nums.length ? `${nums.length} numeric values, range ${Math.min(...nums).toFixed(2)} – ${Math.max(...nums).toFixed(2)}` : "no numeric values";
  const nullOnly = rows.length === 1 && rows[0].every((v) => v === null);
  if (/percent|%/.test(t) && nums.some((n) => n < 0 || n > 100)) (ok = false), (detail = "a percentage outside 0–100");
  if (/per foot/.test(t) && nums.some((n) => n < 1 || n > 20000)) (ok = false), (detail = "cost per foot outside $1–$20,000");
  if (/hours|cost|feet|footage|spend/.test(t) && nums.some((n) => n < 0)) (ok = false), (detail = "negative value for a quantity that can't be negative");
  if (nullOnly) detail = "value is NULL (e.g. an invalidated reading)";
  out.push({ name: "value in expected range", ok, detail });
  return out;
}

function didYouMean(question: string, domain = "drilling"): string[] {
  const pack = loadPack(domain);
  const q = new Set(terms(question).filter((w) => !w.includes(" ")));
  return pack.candidate_questions
    .map((c) => ({ c, s: terms(c.text).filter((w) => q.has(w)).length }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 2)
    .map((x) => x.c.text);
}

const LlmAnswer = z.object({
  sql: z.string().nullable().describe("One Postgres SELECT, or null to abstain"),
  abstain_reason: z.string().nullable(),
  did_you_mean: z.array(z.string()),
  used_fragment_ids: z.array(z.string()),
  assumptions: z.array(z.string()),
});

async function llmSql(input: AnswerInput, lit: Fragment[]) {
  const system = [
    `You write Postgres SQL for ${mod(input.catalog.domain).llm.describe} (search_path = ${input.catalog.schema}). Use only the tables below.`,
    "Business meaning comes from the context fragments in the request; when a fragment defines a term, rule, mapping or exception, apply it.",
    "If the fragments conflict and nothing in the question says which applies, or the data cannot answer the question, return sql = null with a short reason and two did_you_mean options.",
    `Schema:\n${schemaDDL(input.catalog)}`,
  ].join("\n\n");
  const ctx = lit.map((f) => `[${f.id}] (${f.type}, ${f.trust_grade}${f.scope ? `, scope ${f.scope}` : ""}) ${f.title}: ${textOf(f)}`).join("\n");
  const resolutions = input.memory.resolutions.map((r) => `${r.key}: ${r.mode}${r.default_scope ? ` (default ${r.default_scope})` : ""}`).join("; ");
  return claudeJson({
    purpose: "answer",
    userId: input.userId ?? null,
    schema: LlmAnswer,
    system,
    prompt: `Context fragments:\n${ctx || "(none)"}\n\nResolved conflicts: ${resolutions || "none"}\nPersona: ${input.persona ?? "unknown"}\nPinned team definitions: ${JSON.stringify(input.pinned ?? {})}\n\nQuestion: ${input.question}`,
  });
}

export async function answer(input: AnswerInput): Promise<Answer> {
  const domain = input.catalog.domain;
  const r = route(input.question, domain);
  const ret: Retrieval = retrieve(input.question, input.memory, r, { textHits: input.textHits, everythingTokens: input.everythingTokens });
  const byId = new Map(input.memory.fragments.map((f) => [f.id, f]));
  const litFrags = ret.lit.map((l) => byId.get(l.id)!);
  const lit: LitView[] = ret.all.slice(0, 24).map((l) => {
    const f = byId.get(l.id)!;
    return { ...l, title: f.title, type: f.type, section: f.section, source: f.source_id, trust: f.trust_grade, scope: f.scope };
  });
  const base = { question: input.question, route: r, lit, totalGlow: ret.totalGlow, tokensSent: ret.tokensSent, tokensEverything: ret.tokensEverything, columns: [] as string[], rows: [] as unknown[][], checks: [] as Check[] };

  let sql: string | null = null;
  let engine: Answer["engine"] = "compiler";
  let assumptions: string[] = [];
  let used: string[] = [];
  let family = "";
  let abstain: Answer["abstain"];

  if (input.useLLM && llmAvailable()) {
    try {
      const a = await llmSql(input, litFrags);
      engine = "llm";
      sql = a.sql;
      used = a.used_fragment_ids.filter((id) => byId.has(id));
      assumptions = a.assumptions;
      family = "llm";
      if (!sql) abstain = { reason: a.abstain_reason ?? "Not enough context.", did_you_mean: a.did_you_mean };
    } catch {
      engine = "compiler";
    }
  }
  if (engine === "compiler") {
    const c = compileFor(input.question, input.catalog, { fragments: litFrags, resolutions: input.memory.resolutions, persona: input.persona, pinned: input.pinned });
    family = c.family;
    used = c.used;
    if (c.kind === "abstain") {
      abstain = { reason: c.reason, did_you_mean: c.did_you_mean.length ? c.did_you_mean : didYouMean(input.question, domain), conflict: c.conflict };
    } else {
      sql = c.sql;
      assumptions = c.assumptions;
      if (assumptions.length && ret.totalGlow < GLOW_MIN) {
        abstain = {
          reason: `Not enough context: answering would mean assuming ${assumptions.join("; ")}.`,
          did_you_mean: didYouMean(input.question, domain),
        };
      }
    }
  }
  if (abstain) {
    return { ...base, engine, status: "abstained", sql, summary: abstain.reason, assumptions, used, family, abstain };
  }
  const perm = permissionCheck(sql!, input.catalog);
  if (!perm.ok) {
    return { ...base, engine, status: "abstained", sql, checks: [perm], summary: `Refused to run: ${perm.detail}`, assumptions, used, family, abstain: { reason: perm.detail, did_you_mean: [] } };
  }
  if (input.execute === false) return { ...base, engine, status: "answered", sql, checks: [perm], summary: "", assumptions, used, family };
  try {
    const res = await runReadOnly(sql!, 8000, input.catalog.schema);
    const checks = [perm, ...sanityChecks(input.question, res.columns, res.rows)];
    const one = res.rows.length === 1 && res.rows[0].length === 1;
    const fmt = (v: unknown) => (typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : v === null ? "NULL" : String(v));
    const summary = one ? `Answer: ${fmt(res.rows[0][0])}` : `${res.rows.length} rows`;
    return { ...base, engine, status: "answered", sql, columns: res.columns, rows: res.rows, checks, summary, assumptions, used, family };
  } catch (e) {
    return { ...base, engine, status: "answered", sql, checks: [perm, { name: "execution", ok: false, detail: (e as Error).message }], summary: "Query failed", assumptions, used, family, error: (e as Error).message };
  }
}
