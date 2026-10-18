/**
 * Step 3 - messiness report. Generic checks over the raw sources; they never read
 * rules.yaml. Parameterised only by the domain pack's `messiness` section.
 *   duplicates, versioned_rows, unit_mix, nulls, stale_status, renamed_value, term_clash
 */
import { q } from "../db";
import { readDoc, type DomainPack } from "../content";
import type { Catalog } from "./catalog";

export interface Issue {
  check: string;
  severity: "high" | "medium" | "low";
  source: string;
  message: string;
  count: number;
  column?: string;
  evidence_sql?: string;
  details?: Record<string, unknown>;
}

const SEV = { high: 0, medium: 1, low: 2 };
const FT_PER_M = 3.28084;
const qi = (s: string) => `"${s}"`;

async function duplicates(cat: Catalog, table: string, groupCols: string[]): Promise<Issue[]> {
  const cols = cat.byTable[table];
  const first = cols[0].name;
  const [{ n, nd }] = await q<{ n: number; nd: number }>(`SELECT COUNT(*)::int n, COUNT(DISTINCT ${qi(first)})::int nd FROM ${cat.schema}.${table}`);
  if (!(first.endsWith("_id") && n === nd)) return [];
  const rest = cols.slice(1).map((c) => qi(c.name)).join(", ");
  const sql = `SELECT ${rest}, COUNT(*) AS copies FROM ${table} GROUP BY ${rest} HAVING COUNT(*) > 1`;
  const rows = await q(sql.replace(` FROM ${table}`, ` FROM ${cat.schema}.${table}`));
  if (!rows.length) return [];
  const extra = rows.reduce((s, r) => s + Number(r.copies) - 1, 0);
  const details: Record<string, unknown> = {};
  const g = groupCols.find((gc) => gc in rows[0]);
  if (g) {
    const by: Record<string, number> = {};
    for (const r of rows) by[r[g] as string] = (by[r[g] as string] ?? 0) + 1;
    details[`by_${g}`] = by;
  }
  const dateCol = cols.find((c) => c.type === "date")?.name;
  if (dateCol) {
    const ds = rows.map((r) => String(r[dateCol])).sort();
    details.date_range = [ds[0], ds[ds.length - 1]];
  }
  const rigs = g ? Object.keys(details[`by_${g}`] as Record<string, number>) : [];
  const where = rigs.length === 1 ? ` (all on ${rigs[0]}${details.date_range ? `, ${(details.date_range as string[]).join(" to ")}` : ""})` : "";
  return [{ check: "duplicates", severity: "high", source: table, message: `${extra} rows in ${table} duplicate another row except for ${first}${where}.`, count: extra, column: first, evidence_sql: sql, details }];
}

async function versionedRows(cat: Catalog, table: string): Promise<Issue[]> {
  const cols = cat.byTable[table];
  const ver = cols.find((c) => /integer|bigint/.test(c.type) && /(_key|version|_seq)$/.test(c.name));
  if (!ver) return [];
  const versionsOf = async (natural: string[]) => {
    const nat = natural.map(qi).join(", ");
    const sql = `SELECT ${nat}, COUNT(*) AS versions FROM ${table} GROUP BY ${nat} HAVING COUNT(*) > 1`;
    const [{ n }] = await q<{ n: number }>(`SELECT COUNT(*)::int n FROM (${sql.replace(`FROM ${table}`, `FROM ${cat.schema}.${table}`)}) t`);
    return { nat, sql, n };
  };
  // Same descriptive columns, different version number; else the same identifiers re-issued.
  let natural = cols.filter((c) => c !== ver && /text|timestamp|date/.test(c.type)).map((c) => c.name);
  let found = await versionsOf(natural);
  if (!found.n) {
    natural = cols.filter((c) => c !== ver && c.type === "text" && c.name.endsWith("_id")).map((c) => c.name);
    if (!natural.length) return [];
    found = await versionsOf(natural);
  }
  const { nat, sql, n } = found;
  if (!n) return [];
  const value = cols.find((c) => c !== ver && !natural.includes(c.name) && /double|numeric|integer/.test(c.type));
  let msg = `${n.toLocaleString("en-US")} records in ${table} have several versions (same ${natural.join(", ")}; different ${ver.name}).`;
  const details: Record<string, unknown> = { version_column: ver.name, natural_key: natural };
  if (value) {
    const [{ k }] = await q<{ k: number }>(
      `SELECT COUNT(*)::int k FROM (SELECT ${qi(value.name)} v, ${qi(ver.name)} ver, ROW_NUMBER() OVER (PARTITION BY ${nat} ORDER BY ${qi(ver.name)} DESC) rn FROM ${cat.schema}.${table}) t WHERE rn = 1 AND v IS NULL AND ver > 1`,
    );
    details.latest_version_null = k;
    if (k) msg += ` In ${k} of them the newest version has a NULL ${value.name}: "latest non-null" and "latest" disagree.`;
  }
  return [{ check: "versioned_rows", severity: "medium", source: table, message: msg, count: n, column: ver.name, evidence_sql: sql, details }];
}

async function unitMix(cat: Catalog, table: string, groupCols: string[], factor: number, note: string): Promise<Issue[]> {
  const cols = cat.byTable[table];
  const g = groupCols.find((gc) => cols.some((c) => c.name === gc));
  if (!g) return [];
  const flagged = new Map<string, { cols: string[]; ratio: number }>();
  for (const c of cols.filter((c) => c.type === "double precision")) {
    const rows = await q<{ grp: string; mx: number }>(
      `SELECT ${qi(g)} grp, percentile_cont(0.5) WITHIN GROUP (ORDER BY ${qi(c.name)}) mx FROM ${cat.schema}.${table} WHERE ${qi(c.name)} > 0 GROUP BY 1`,
    );
    const vals = rows.filter((r) => r.mx !== null);
    if (vals.length < 4 || vals.some((r) => r.mx <= 0)) continue;
    const sorted = vals.map((r) => r.mx).sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)];
    // a group sitting roughly 1/factor of the typical level (allowing for bigger or smaller cases)
    // A large factor (thousands) leaves room for groups of very different sizes; a small one (feet/metres) does not.
    const [lo, hi, nlo, nhi] = factor >= 100 ? [0.2, 5, 0.1, 10] : [0.5, 1.65, 0.7, 1.4];
    const low = vals.filter((r) => r.mx / med > lo / factor && r.mx / med < hi / factor);
    const normal = vals.filter((r) => r.mx / med > nlo && r.mx / med < nhi);
    if (low.length && normal.length >= vals.length / 2) {
      const key = low.map((r) => r.grp).sort().join(",");
      const ratio = med / (low.reduce((s, r) => s + r.mx, 0) / low.length);
      const cur = flagged.get(key);
      flagged.set(key, { cols: [...(cur?.cols ?? []), c.name], ratio });
    }
  }
  return [...flagged.entries()].map(([key, v]) => ({
    check: "unit_mix", severity: "high" as const, source: table,
    message: `${table}.${v.cols.join(" / ")}: ${key.split(",").join(", ")} run ~${v.ratio.toFixed(2)}x lower than the other ${g}s — looks like ${note}.`,
    count: key.split(",").length, column: v.cols.join(", "),
    evidence_sql: `SELECT ${g}, percentile_cont(0.5) WITHIN GROUP (ORDER BY ${v.cols[0]}) AS median FROM ${table} GROUP BY 1 ORDER BY 2`, details: { groups: key.split(","), ratio: Math.round(v.ratio * 1000) / 1000 },
  }));
}

async function nulls(cat: Catalog, table: string): Promise<Issue[]> {
  const cols = cat.byTable[table];
  const sel = cols.map((c) => `COUNT(*) FILTER (WHERE ${qi(c.name)} IS NULL)::int AS ${qi(c.name)}`).join(", ");
  const [row] = await q<Record<string, number>>(`SELECT COUNT(*)::int AS __n, ${sel} FROM ${cat.schema}.${table}`);
  const n = row.__n;
  const out: Issue[] = [];
  for (const c of cols) {
    const k = row[c.name];
    if (!k || !n) continue;
    const rate = k / n;
    const sev = c.type === "text" && rate < 0.5 ? "medium" : "low";
    out.push({
      check: "nulls", severity: sev, source: table, column: c.name, count: k,
      message: `${table}.${c.name} is NULL in ${k.toLocaleString("en-US")} rows (${Math.round(rate * 100)}%).${sev === "medium" ? " A missing category often means something (unknown, under review) and needs a rule." : ""}`,
      evidence_sql: `SELECT * FROM ${table} WHERE ${c.name} IS NULL LIMIT 20`, details: { rate: Math.round(rate * 10000) / 10000 },
    });
  }
  return out;
}

async function staleStatus(cat: Catalog, cfg: NonNullable<DomainPack["messiness"]>["freshness"], asOf: string): Promise<Issue[]> {
  const sc = cat.schema;
  const out: Issue[] = [];
  for (const f of cfg ?? []) {
    const active = f.active_values.map((v) => `'${v}'`).join(", ");
    const seen = f.last_seen_sql.trim().replace(/\bFROM (\w+)/g, `FROM ${sc}.$1`).replace(/\bJOIN (\w+)/g, `JOIN ${sc}.$1`);
    const sql = `WITH seen AS (${seen}) SELECT t.${f.key} AS key, seen.last_seen FROM ${sc}.${f.table} t LEFT JOIN seen ON seen.key = t.${f.key}
      WHERE t.${f.status_col} IN (${active}) AND (seen.last_seen IS NULL OR seen.last_seen < DATE '${asOf}' - ${Number(f.max_age_days)})`;
    const rows = await q<{ key: string }>(sql);
    if (!rows.length) continue;
    const keys = rows.map((r) => r.key).sort();
    out.push({
      check: "stale_status", severity: "high", source: f.table, column: f.status_col, count: keys.length,
      message: `${keys.length} rows in ${f.table} say ${f.status_col} in (${active}) but show no activity for ${f.max_age_days}+ days before ${asOf}: ${keys.slice(0, 12).join(", ")}${keys.length > 12 ? ` and ${keys.length - 12} more` : ""}.`,
      evidence_sql: sql.split(`${sc}.`).join(""), details: { keys },
    });
  }
  return out;
}

const initials = (s: string) => (s.match(/[A-Za-z]+/g) ?? []).map((w) => w[0]).join("").toUpperCase();
function similarNames(a: string, b: string) {
  const ta = new Set(a.toLowerCase().match(/[a-z]+/g)), tb = b.toLowerCase().match(/[a-z]+/g) ?? [];
  if (tb.some((w) => ta.has(w))) return true;
  const pa = a.match(/^[A-Za-z]+/)?.[0] ?? "", pb = b.match(/^[A-Za-z]+/)?.[0] ?? "";
  return (pb.length <= 4 && initials(a) === pb.toUpperCase()) || (pa.length <= 4 && initials(b) === pa.toUpperCase());
}

async function renamedValues(cat: Catalog, table: string, dateCol: string): Promise<Issue[]> {
  const out: Issue[] = [];
  for (const c of cat.byTable[table].filter((c) => c.type === "text" && !c.name.endsWith("_id") && c.name !== "status")) {
    const rows = await q<{ v: string; first_seen: string; last_seen: string; n: number }>(
      `SELECT ${qi(c.name)} v, MIN(${qi(dateCol)})::text first_seen, MAX(${qi(dateCol)})::text last_seen, COUNT(*)::int n FROM ${cat.schema}.${table}
       WHERE ${qi(dateCol)} IS NOT NULL AND ${qi(c.name)} IS NOT NULL GROUP BY 1`,
    );
    if (rows.length < 2 || rows.length > 40) continue;
    for (const a of rows) for (const b of rows) {
      if (a.v !== b.v && a.last_seen < b.first_seen && similarNames(a.v, b.v)) {
        out.push({
          check: "renamed_value", severity: "medium", source: table, column: c.name, count: a.n + b.n,
          message: `${table}.${c.name}: '${a.v}' stops on ${a.last_seen} and '${b.v}' starts on ${b.first_seen} — probably the same thing renamed.`,
          evidence_sql: `SELECT ${c.name}, MIN(${dateCol}), MAX(${dateCol}) FROM ${table} GROUP BY 1`, details: { old: a.v, new: b.v },
        });
      }
    }
  }
  return out;
}

const POLARITY: [RegExp, "+" | "-"][] = [[/\bexclud\w*|\bnet of\b/, "-"], [/\binclud\w*|\bstay in\b/, "+"]];
const sentences = (text: string) => text.replace(/[*_`]/g, "").split(/(?<=[.!?])\s+|\n(?=\s*(?:\d+\.|-|#))/).map((s) => s.trim()).filter(Boolean);

export function termClash(pack: DomainPack): Issue[] {
  const docs = pack.documents.filter((d) => d.kind !== "metrics_yaml").map((d) => ({ d, text: readDoc(pack.domain, d.id) }));
  const out: Issue[] = [];
  const seen = new Set<string>();
  for (const kt of pack.key_terms) {
    const stances: Record<string, Partial<Record<"+" | "-", { doc: string; text: string }>>> = {};
    for (const { d, text } of docs) {
      for (const s of sentences(text)) {
        const low = s.toLowerCase();
        if (!kt.synonyms.some((syn) => new RegExp(`(?<![a-z])${syn.toLowerCase().replace(/[.*+?^${}()|[\]\\$]/g, "\\$&")}(?![a-z])`).test(low))) continue;
        for (const [re, pol] of POLARITY) {
          const m = re.exec(low);
          if (!m) continue;
          const obj = (low.slice(m.index + m[0].length).match(/[a-z]+/g) ?? []).find((w) => !["the", "a", "all", "any", "of"].includes(w));
          if (obj) (stances[obj] ??= {})[pol] ??= { doc: d.id, text: s };
          break;
        }
      }
    }
    for (const [obj, p] of Object.entries(stances)) {
      if (!p["+"] || !p["-"] || p["+"].doc === p["-"].doc) continue;
      const k = `${p["-"].doc}|${p["+"].doc}|${obj}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({
        check: "term_clash", severity: "high", source: `${p["-"].doc} vs ${p["+"].doc}`, column: kt.term, count: 2,
        message: `'${kt.term}': ${p["-"].doc} excludes ${obj}, ${p["+"].doc} includes it.`,
        details: { term: kt.term, object: obj, excludes: p["-"], includes: p["+"] },
      });
    }
  }
  return out;
}

export async function messinessReport(pack: DomainPack, cat: Catalog): Promise<Issue[]> {
  const cfg = pack.messiness ?? {};
  const asOf = String(cfg.as_of ?? "2024-09-30");
  const issues: Issue[] = [];
  for (const t of cat.tables) {
    const groups = cfg.group_columns ?? [];
    issues.push(...(await duplicates(cat, t, groups)), ...(await versionedRows(cat, t)), ...(await unitMix(cat, t, groups, cfg.unit_factor ?? FT_PER_M, cfg.unit_note ?? "metres vs feet")), ...(await nulls(cat, t)));
  }
  issues.push(...(await staleStatus(cat, cfg.freshness, asOf)));
  for (const [t, dc] of Object.entries(cfg.rename_date_columns ?? {})) issues.push(...(await renamedValues(cat, t, dc)));
  issues.push(...termClash(pack));
  return issues.sort((a, b) => SEV[a.severity] - SEV[b.severity] || a.check.localeCompare(b.check) || a.source.localeCompare(b.source));
}
