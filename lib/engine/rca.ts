/**
 * Step 5 - messiness, organised. Issues from the generic checks (and the context database's
 * standards) are grouped into clusters; a root-cause view traces which extracted tags are
 * unreliable because of which data problem; and every data gap gets ranked ways to handle
 * it, the best one first, ready to become a rule. Pure: no database access.
 */
import type { DomainPack } from "../content";
import type { ModelAction } from "../model/apply";
import { matchesTerm } from "../model/seed";
import type { ContextItem, ContextModel } from "../model/types";
import type { Catalog } from "./catalog";
import type { Issue } from "./messiness";
import type { Fragment } from "./types";

export type Severity = Issue["severity"];
const SEV: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

export const CLUSTERS = [
  { id: "identity", label: "Identity & duplicates", checks: ["duplicates", "versioned_rows", "id_pattern"], blurb: "Rows counted twice or re-issued, and IDs that don't follow the standard." },
  { id: "units", label: "Units & scales", checks: ["unit_mix", "unit"], blurb: "The same measure stored in different units or scales." },
  { id: "gaps", label: "Missing data", checks: ["nulls"], blurb: "Blank values that answers must handle on purpose." },
  { id: "drift", label: "Stale & drifting values", checks: ["stale_status", "renamed_value"], blurb: "Statuses that stopped being true, and values renamed over time." },
  { id: "meaning", label: "Conflicting meanings", checks: ["term_clash"], blurb: "Documents that disagree about what a term includes." },
  { id: "standards", label: "Not mapped to the database", checks: ["unmapped"], blurb: "Columns with no standard field in the context database yet." },
  { id: "extraction", label: "Extraction & tagging", checks: ["chunk_small", "low_confidence", "doc_class"], blurb: "Passages cut too short, pieces the AI may have misread, and documents filed under the wrong class." },
] as const;
export type ClusterId = (typeof CLUSTERS)[number]["id"];
export const clusterOf = (check: string): ClusterId => CLUSTERS.find((c) => (c.checks as readonly string[]).includes(check))?.id ?? "standards";

export interface Cluster { id: ClusterId; label: string; blurb: string; severity: Severity | null; issues: number[]; tables: string[]; affected: number }

export function clusterIssues(issues: Issue[]): Cluster[] {
  return CLUSTERS.map((c) => {
    const idx = issues.map((i, k) => [i, k] as const).filter(([i]) => clusterOf(i.check) === c.id).map(([, k]) => k);
    const mine = idx.map((k) => issues[k]);
    const sev = mine.reduce<Severity | null>((s, i) => (s === null || SEV[i.severity] < SEV[s] ? i.severity : s), null);
    return { id: c.id, label: c.label, blurb: c.blurb, severity: sev, issues: idx, tables: [...new Set(mine.map((i) => i.source))], affected: mine.reduce((a, i) => a + i.count, 0) };
  });
}

const FIX: Record<string, string> = {
  duplicates: "Count each duplicate group once (deduplicate on every column except the ID).",
  versioned_rows: "Use one version per record, and decide whether that is the latest or the latest non-blank.",
  id_pattern: "Normalise IDs to the standard pattern before joining.",
  unit_mix: "Convert the outlying groups to the standard unit before comparing or summing.",
  unit: "Convert to the standard unit before comparing or summing.",
  nulls: "Handle blanks on purpose: choose how under Decide gaps.",
  stale_status: "Treat a status as current only when there is recent activity behind it.",
  renamed_value: "Map the old value to the new one so history and today line up.",
  term_clash: "Choose one meaning, or keep each team's meaning with a default (the Health tab settles the tested conflict too).",
  unmapped: "Map the column to a standard field, or mark it out of scope.",
  chunk_small: "Re-chunk it together with the surrounding passage so it keeps its context.",
  low_confidence: "Have a person check it against the source, or re-extract it.",
  doc_class: "Confirm or correct which kind of document it is.",
};

export interface RootCause {
  tag: { id: string; name: string; family: string };
  fragments: { id: string; title: string }[];
  causes: { issue: number; check: string; cluster: ClusterId; severity: Severity; where: string; message: string; fix: string }[];
  severity: Severity;
}

const cols = (i: Issue) => (i.column ?? "").split(/,\s*|\s*\/\s*/).filter(Boolean);

/** Model items an issue touches: the fields for its columns, the entity for its table, the term it's about. */
function itemsFor(i: Issue, model: ContextModel): Set<string> {
  const live = model.items.filter((x) => x.status !== "superseded" && x.status !== "deprecated");
  const hit = new Set<string>();
  if (i.check === "term_clash") {
    const term = String(i.details?.term ?? i.column ?? "");
    for (const it of live) if (term && matchesTerm(it, term)) hit.add(it.id);
  } else {
    for (const it of live) {
      if (it.family === "field" && cols(i).some((c) => ((it.spec?.columns as string[] | undefined) ?? []).includes(c) || it.name === c)) hit.add(it.id);
      if (it.family === "entity" && it.spec?.table === i.source && i.check !== "nulls") hit.add(it.id);
    }
  }
  // What is defined in terms of those items inherits the problem: rules, metrics and concepts one link away.
  const byId = new Map(live.map((x) => [x.id, x]));
  for (const l of model.links) {
    if (hit.has(l.dst) && ["rule", "metric", "concept"].includes(byId.get(l.src)?.family ?? "")) hit.add(l.src);
    if (hit.has(l.src) && l.kind === "derives_from" && byId.get(l.dst)?.family === "metric") hit.add(l.dst);
  }
  return hit;
}

/**
 * Which extracted tags are unreliable, and the data problem behind each. A tag is the model
 * item a fragment files under; it is affected when an issue touches that item, or (for two
 * documents disagreeing) when the fragment comes from one of the two documents.
 */
export function rootCauses(issues: Issue[], fragments: Fragment[], model: ContextModel | null, filing: Record<string, { id: string; name: string } | null>): RootCause[] {
  if (!model) return [];
  const extracted = fragments.filter((f) => f.status !== "rejected" && f.source_id !== "intent_profile");
  const byTag = new Map<string, RootCause>();
  const item = (id: string) => model.items.find((x) => x.id === id);
  issues.forEach((i, k) => {
    const touched = itemsFor(i, model);
    const docs = i.check === "term_clash" ? [String((i.details?.excludes as { doc?: string })?.doc ?? ""), String((i.details?.includes as { doc?: string })?.doc ?? "")] : [];
    // Extraction issues name the pieces they affect directly.
    const direct = i.details?.fragmentIds as string[] | undefined;
    for (const f of extracted) {
      const tag = filing[f.id];
      if (!tag) continue;
      const fromClashDoc = docs.includes(f.source_id) && touched.has(tag.id);
      if (direct ? !direct.includes(f.id) : !touched.has(tag.id) && !fromClashDoc) continue;
      const it = item(tag.id);
      const rc = byTag.get(tag.id) ?? { tag: { id: tag.id, name: tag.name, family: it?.family ?? "concept" }, fragments: [], causes: [], severity: "low" as Severity };
      if (!rc.fragments.some((x) => x.id === f.id)) rc.fragments.push({ id: f.id, title: f.title });
      if (!rc.causes.some((c) => c.issue === k)) {
        rc.causes.push({ issue: k, check: i.check, cluster: clusterOf(i.check), severity: i.severity, where: i.check === "term_clash" ? i.source : `${i.source}${i.column ? `.${i.column}` : ""}`, message: i.message, fix: FIX[i.check] ?? "Review the data behind it." });
        if (SEV[i.severity] < SEV[rc.severity]) rc.severity = i.severity;
      }
      byTag.set(tag.id, rc);
    }
  });
  return [...byTag.values()].sort((a, b) => SEV[a.severity] - SEV[b.severity] || b.causes.length - a.causes.length || a.tag.name.localeCompare(b.tag.name));
}

// ------------------------------------------------------------------ data gaps
export type GapStrategyId = "derive" | "unknown_bucket" | "exclude_disclose" | "impute" | "ask_owner";
export interface GapStrategy { id: GapStrategyId; label: string; how: string; why: string; score: number }
export interface GapPlan { issue: number; table: string; column: string; rate: number; rows: number; type: string; field: { id: string; name: string } | null; strategies: GapStrategy[]; recommended: GapStrategyId }

/** Ranked ways to handle each blank column, from what the data and the context database say about it. */
export function gapPlans(issues: Issue[], cat: Catalog | null, model: ContextModel | null, pack: DomainPack): GapPlan[] {
  return issues.map((i, k) => [i, k] as const).filter(([i]) => i.check === "nulls" && i.column).map(([i, k]) => {
    const column = i.column!, table = i.source;
    const type = cat?.byTable[table]?.find((c) => c.name === column)?.type ?? "text";
    const rate = Number(i.details?.rate ?? 0);
    const field = model?.items.find((x) => x.family === "field" && (((x.spec?.columns as string[] | undefined) ?? []).includes(column) || x.name === column)) as ContextItem | undefined;
    const alt = ((field?.spec?.columns as string[] | undefined) ?? []).find((c) => c !== column && cat?.byTable[table]?.some((x) => x.name === c));
    const numeric = /double|numeric|integer|bigint|real/.test(type);
    const isId = column.endsWith("_id");
    const isCategory = !numeric && !/date|time/.test(type);
    const system = (pack.systems ?? []).find((s) => s.items.some((x) => x.table === table));
    const owner = field?.owner ?? system?.owner ?? "the data owner";
    const pct = `${Math.round(rate * 100)}%`;
    const strategies: GapStrategy[] = [
      { id: "derive", label: "Derive it from another column", how: alt ? `Use ${alt} where ${column} is blank.` : "No equivalent column was found.", why: alt ? `The context database lists ${alt} as another name for the same field.` : "Nothing to derive from.", score: alt ? 0.92 : 0 },
      { id: "unknown_bucket", label: "Group blanks as \"Unknown\"", how: `Report blank ${column} as its own "Unknown" group, never silently dropped.`, why: "A missing category usually means something (not yet assigned, under review); hiding it skews shares.", score: isCategory && !isId ? (rate < 0.5 ? 0.88 : 0.7) : 0 },
      { id: "exclude_disclose", label: "Leave out, and say so", how: `Exclude rows with blank ${column} from sums and averages, and state how many were left out.`, why: isId ? "An ID can't be guessed; joining on blanks would mix records." : "Honest and simple; the answer stays correct for the rows that have a value.", score: isId ? 0.9 : numeric ? (rate >= 0.1 ? 0.8 : 0.66) : 0.4 },
      { id: "impute", label: "Estimate from similar rows", how: `Fill blank ${column} with the median of comparable rows, and mark the result as estimated.`, why: rate < 0.05 ? `Only ${pct} is blank, so an estimate barely moves totals.` : `${pct} is blank: estimates would carry real weight, so use with care.`, score: numeric && !isId ? (rate < 0.05 ? 0.74 : rate < 0.15 ? 0.45 : 0.2) : 0 },
      { id: "ask_owner", label: `Ask ${owner} to fill it in`, how: `Send the ${i.count.toLocaleString("en-US")} blank rows to ${owner}${system ? ` in ${system.name}` : ""}.`, why: "Fixes it at the source, for every future answer too; slower.", score: rate >= 0.3 ? 0.6 : 0.35 },
    ];
    const ranked = strategies.filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
    return { issue: k, table, column, rate, rows: i.count, type, field: field ? { id: field.id, name: field.name } : null, strategies: ranked, recommended: ranked[0].id };
  }).sort((a, b) => b.rate - a.rate);
}

export const gapRuleId = (table: string, column: string) => `rule.gap_${table}_${column}`.toLowerCase().replace(/[^a-z0-9_.]+/g, "_");

/** The rule a chosen gap strategy becomes in the context database (linked to its field when known). */
export function gapRule(plan: GapPlan, strategy: GapStrategyId): ModelAction[] {
  const s = plan.strategies.find((x) => x.id === strategy) ?? plan.strategies[0];
  const id = gapRuleId(plan.table, plan.column);
  return [
    {
      type: "add_item",
      item: {
        id, family: "rule", subtype: "data_quality", name: `Blank ${plan.column} in ${plan.table}`,
        description: `${s.how} ${s.why}`,
        spec: { statement: `When ${plan.table}.${plan.column} is blank: ${s.how.charAt(0).toLowerCase()}${s.how.slice(1)} Answers say how many rows this affected.`, rationale: s.why, strategy: s.id },
        origins: [{ kind: "wis", note: `Data gap handling chosen in Step 5 (${Math.round(plan.rate * 100)}% blank)` }],
      },
    },
    ...(plan.field ? [{ type: "link" as const, src: id, dst: plan.field.id, kind: "applies_to" as const }] : []),
  ];
}
