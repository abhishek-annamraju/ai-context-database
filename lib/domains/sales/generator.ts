/**
 * Synthetic data for Keyline Identity (B2B identity-security sales), 2024-01-01 to 2024-09-30.
 *
 * A clean simulation of deals moving through stages with CPQ quotes, then eight planted
 * traps (content/domains/sales/rules.yaml). Fixed seed keeps gold answers stable.
 */
import fs from "node:fs";
import path from "node:path";
import { Rng, round } from "../../sim/rng";
import { loadSchema, type Row, type TableSpec } from "../../sim/load";

export const SEED = 11;
export const AS_OF = "2024-09-30";
const DAYS = 274;
const DAY_MS = 86_400_000;
const START = Date.UTC(2024, 0, 1);
export const dateOf = (d: number) => new Date(START + d * DAY_MS).toISOString().slice(0, 10);
const tsOf = (d: number, h: number) => new Date(START + d * DAY_MS + Math.round(h * 3600) * 1000).toISOString().slice(0, 19);

// Traps (authoritative descriptions: content/domains/sales/rules.yaml)
export const DUP_REGION = "EMEA";
export const DUP_MONTH = "2024-02";
export const THOUSANDS_REPS = ["SR-129", "SR-130", "SR-131", "SR-132"] as const;
export const BUNDLED_TEAM = "Strategic";
export const RENAME = { from: "SMB", to: "SMB Velocity", date: "2024-05-01" };
export const STALE_DAYS = 90;
export const FISCAL_START_MONTH = 2;
export const COVERAGE_MULTIPLE = 1.5;

const OPEN = ["Discovery", "Evaluation", "Proposal", "Negotiation"];
const TEAMS: [string, string, number, number][] = [
  // team, segment, annual quota, typical deal size
  ["Strategic", "Enterprise", 2_400_000, 240_000],
  ["Enterprise", "Enterprise", 1_600_000, 110_000],
  ["Mid-Market", "Mid-Market", 1_000_000, 42_000],
  ["SMB", "SMB", 600_000, 14_000],
];
// 32 reps: [team index, region]
const REP_PLAN: [number, string][] = [
  ...Array.from({ length: 2 }, () => [0, "NA"] as [number, string]), ...Array.from({ length: 2 }, () => [0, "EMEA"] as [number, string]),
  ...Array.from({ length: 4 }, () => [1, "NA"] as [number, string]), ...Array.from({ length: 3 }, () => [1, "EMEA"] as [number, string]),
  ...Array.from({ length: 5 }, () => [2, "NA"] as [number, string]), ...Array.from({ length: 3 }, () => [2, "EMEA"] as [number, string]),
  ...Array.from({ length: 6 }, () => [3, "NA"] as [number, string]), ...Array.from({ length: 3 }, () => [3, "EMEA"] as [number, string]),
  [1, "APAC"], [2, "APAC"], [2, "APAC"], [3, "APAC"],
];
const FIRST = ["Alex", "Bri", "Cam", "Dani", "Eve", "Finn", "Gia", "Hal", "Ines", "Jae", "Kai", "Lou", "Mo", "Noor", "Oli", "Pat", "Rae", "Sky", "Tess", "Val", "Wren", "Yas", "Zed", "Ari", "Bo", "Cleo", "Dex", "Esme", "Fox", "Gus", "Hana", "Ivo"];
const LAST = ["Abara", "Berg", "Costa", "Dahl", "Eze", "Frey", "Gold", "Holm", "Iqbal", "Juarez", "Kowal", "Lind", "Marsh", "Nakai", "Oduya", "Price"];
const INDUSTRIES = ["Healthcare", "Financial Services", "Retail", "Technology", "Manufacturing", "Public Sector"];
const WORDS = ["Apex", "Birch", "Cobalt", "Delta", "Ember", "Fjord", "Granite", "Harbor", "Iris", "Juniper", "Kestrel", "Lumen", "Maple", "Nimbus", "Onyx", "Pioneer", "Quarry", "Raven", "Summit", "Tidal"];
const SUFFIX = ["Health", "Bank", "Retail", "Labs", "Works", "Group", "Systems", "Partners", "Logistics", "Foods"];
const SOURCES: [string | null, number][] = [["Marketing", 0.4], ["Sales", 0.35], ["Partner", 0.12], [null, 0.13]];

export const TABLES: TableSpec = {
  reps: [["rep_id", "text"], ["rep_name", "text"], ["team", "text"], ["region", "text"], ["hire_date", "date"], ["annual_quota_usd", "double precision"]],
  accounts: [["account_id", "text"], ["account_name", "text"], ["industry", "text"], ["region", "text"], ["created_date", "date"]],
  deals: [
    ["deal_id", "text"], ["account_id", "text"], ["rep_id", "text"], ["deal_type", "text"], ["segment", "text"], ["source", "text"], ["stage", "text"],
    ["amount_usd", "double precision"], ["services_usd", "double precision"], ["created_date", "date"], ["close_date", "date"],
  ],
  stage_history: [["deal_id", "text"], ["stage", "text"], ["entered_ts", "timestamp"], ["step", "integer"]],
  quotes: [["quote_id", "text"], ["deal_id", "text"], ["quote_version", "integer"], ["issued_date", "date"], ["net_price_usd", "double precision"], ["discount_pct", "double precision"], ["status", "text"]],
};
export type Frames = Record<keyof typeof TABLES, Row[]>;

export interface Manifest {
  duplicatedDeals: number;
  thousandsDeals: number;
  unattributedDeals: number;
  quoteVersions: number;
  renamedDeals: number;
  bundledDeals: number;
  staleOpenDeals: string[];
  fiscalStartMonth: number;
}

export function simulate(seed = SEED): Frames {
  const rng = new Rng(seed);
  const f: Frames = { reps: [], accounts: [], deals: [], stage_history: [], quotes: [] };
  REP_PLAN.forEach(([ti, region], i) => {
    const [team, , quota] = TEAMS[ti];
    f.reps.push({ rep_id: `SR-${101 + i}`, rep_name: `${FIRST[i]} ${LAST[(i * 5) % LAST.length]}`, team, region, hire_date: dateOf(-rng.int(120, 2200)), annual_quota_usd: round(quota * rng.uniform(0.9, 1.1) / 10000) * 10000 });
  });
  const regions = ["NA", "EMEA", "APAC"];
  for (let i = 1; i <= 600; i++) {
    const region = rng.weighted([["NA", 0.55], ["EMEA", 0.33], ["APAC", 0.12]] as const);
    f.accounts.push({ account_id: `ACC-${String(i).padStart(4, "0")}`, account_name: `${WORDS[i % WORDS.length]} ${SUFFIX[(i * 3) % SUFFIX.length]} ${i}`, industry: rng.choice(INDUSTRIES), region, created_date: dateOf(-rng.int(30, 1500)) });
  }
  const accountsBy: Record<string, string[]> = Object.fromEntries(regions.map((r) => [r, f.accounts.filter((a) => a.region === r).map((a) => a.account_id as string)]));
  const seen = new Set<string>();
  const wonArr = f.reps.map(() => 0);
  let n = 0, qn = 0;
  for (let day = 0; day < DAYS; day++) {
    const dow = new Date(START + day * DAY_MS).getUTCDay();
    const k = rng.poisson(dow === 0 || dow === 6 ? 0.8 : 8);
    for (let j = 0; j < k; j++) {
      const ri = rng.int(0, f.reps.length);
      const rep = f.reps[ri];
      const [team, segment, , size] = TEAMS[REP_PLAN[ri][0]];
      let account_id = rng.choice(accountsBy[rep.region as string]);
      while (seen.has(`${account_id}|${rep.rep_id}|${day}`)) account_id = rng.choice(accountsBy[rep.region as string]);
      seen.add(`${account_id}|${rep.rep_id}|${day}`);
      n++;
      const deal_id = `D-${String(n).padStart(5, "0")}`;
      const deal_type = rng.weighted([["New Logo", 0.45], ["Expansion", 0.35], ["Renewal", 0.2]] as const);
      const arr = round(Math.max(size * 0.25, rng.gamma(4, size / 4)) / 100) * 100;
      const services = deal_type === "New Logo" && (team === "Strategic" || team === "Enterprise") ? round(arr * rng.uniform(0.12, 0.25) / 100) * 100 : deal_type === "Renewal" ? 0 : round(arr * rng.uniform(0, 0.08) / 100) * 100;
      const deal: Row = {
        deal_id, account_id, rep_id: rep.rep_id, deal_type, segment, source: rng.weighted(SOURCES), stage: "Discovery",
        amount_usd: team === BUNDLED_TEAM ? arr + services : arr, services_usd: services, created_date: dateOf(day), close_date: null,
      };
      f.deals.push(deal);
      let step = 0;
      const hist = (stage: string, d: number) => f.stage_history.push({ deal_id, stage, entered_ts: tsOf(d, 8 + rng.uniform(0, 10)), step: ++step });
      hist("Discovery", day);
      const winP = team === "Strategic" ? 0.38 : team === "Enterprise" ? 0.34 : deal_type === "Renewal" ? 0.7 : 0.3;
      const stalls = rng.next() < 0.16;
      const stallAt = rng.int(0, 4);
      let d = day;
      let quote: { id: string; v: number; price: number; disc: number } | null = null;
      const issue = (status: string, at: number) => {
        if (!quote) return;
        f.quotes.push({ quote_id: quote.id, deal_id, quote_version: ++quote.v, issued_date: dateOf(at), net_price_usd: round(quote.price * (1 - quote.disc / 100), 2), discount_pct: quote.disc, status });
      };
      for (let s = 1; s <= 4; s++) {
        if (stalls && s - 1 >= stallAt) break;
        d += Math.max(2, Math.round(rng.gamma(3, team === "SMB" ? 3 : team === "Mid-Market" ? 5 : 8)));
        if (d >= DAYS) break;
        // a deal can be lost at any stage after discovery
        if (s >= 2 && rng.next() < (1 - winP) / 3) {
          deal.stage = "Closed Lost";
          deal.close_date = dateOf(d);
          hist("Closed Lost", d);
          issue("Declined", d);
          break;
        }
        if (s === 4) {
          deal.stage = "Closed Won";
          deal.close_date = dateOf(d);
          wonArr[ri] += arr;
          hist("Closed Won", d);
          issue("Signed", d);
          if (rng.next() < 0.18 && d + 5 < DAYS) {
            quote!.price = round(quote!.price * rng.uniform(1.05, 1.2), 2);
            issue("Signed", d + rng.int(3, Math.min(30, DAYS - d)));
          }
          break;
        }
        deal.stage = OPEN[s];
        hist(OPEN[s], d);
        if (OPEN[s] === "Proposal") {
          quote = { id: `Q-${String(++qn).padStart(5, "0")}`, v: 0, price: arr + services, disc: round(rng.uniform(5, 18), 1) };
          issue("Sent", d);
        } else if (OPEN[s] === "Negotiation" && quote) {
          const revisions = rng.int(0, 3);
          for (let r = 0; r < revisions; r++) {
            quote.disc = round(Math.min(35, quote.disc + rng.uniform(1, 6)), 1);
            if (d + r * 2 >= DAYS) break;
            issue("Sent", d + r * 2);
          }
        }
      }
    }
  }
  // Annual quotas set around each rep's actual pace, so some hit quota and some miss.
  const factors = [1.25, 1.6, 1.4, 1.1, 1.5, 1.3, 1.7, 1.2];
  f.reps.forEach((r, i) => (r.annual_quota_usd = Math.max(200_000, round(((wonArr[i] * 12) / 9) * factors[i % factors.length] / 10_000) * 10_000)));
  return f;
}

export function applyTraps(f: Frames): Manifest {
  const repRegion = new Map(f.reps.map((r) => [r.rep_id, r.region]));
  const repTeam = new Map(f.reps.map((r) => [r.rep_id, r.team]));
  // 1. The CRM migration imported February EMEA deals twice (new deal_id, identical content).
  const dup = f.deals.filter((d) => repRegion.get(d.rep_id) === DUP_REGION && String(d.created_date).startsWith(DUP_MONTH));
  let next = f.deals.length;
  for (const d of dup) f.deals.push({ ...d, deal_id: `D-${String(++next).padStart(5, "0")}` });
  // 2. APAC reps' legacy CPQ writes amount_usd in thousands.
  let thousands = 0;
  for (const d of f.deals) if ((THOUSANDS_REPS as readonly string[]).includes(d.rep_id as string)) (d.amount_usd = round((d.amount_usd as number) / 1000, 2)), thousands++;
  // 5. The SMB segment was renamed SMB Velocity on 2024-05-01.
  let renamed = 0;
  for (const d of f.deals) if (d.segment === RENAME.from && String(d.created_date) >= RENAME.date) (d.segment = RENAME.to), renamed++;
  const last = new Map<string, string>();
  for (const h of f.stage_history) if (String(h.entered_ts) > (last.get(h.deal_id as string) ?? "")) last.set(h.deal_id as string, String(h.entered_ts));
  const cutoff = new Date(Date.parse(AS_OF) - STALE_DAYS * DAY_MS).toISOString().slice(0, 10);
  return {
    duplicatedDeals: dup.length,
    thousandsDeals: thousands,
    unattributedDeals: f.deals.filter((d) => d.source === null).length,
    quoteVersions: f.quotes.filter((q) => (q.quote_version as number) > 1).length,
    renamedDeals: renamed,
    bundledDeals: f.deals.filter((d) => repTeam.get(d.rep_id) === BUNDLED_TEAM && (d.services_usd as number) > 0).length,
    staleOpenDeals: f.deals.filter((d) => OPEN.includes(d.stage as string) && (last.get(d.deal_id as string) ?? "") < cutoff).map((d) => d.deal_id as string).sort(),
    fiscalStartMonth: FISCAL_START_MONTH,
  };
}

export function build(seed = SEED): { frames: Frames; manifest: Manifest } {
  const frames = simulate(seed);
  const manifest = applyTraps(frames);
  return { frames, manifest };
}

/** Document 8 is generated from the quotas so it always matches the data. */
export function quotaPlanDoc(f: Frames): string {
  const lines = [
    "# FY2025 Quota Plan — Keyline Identity",
    "",
    "Owner: Revenue Operations. Approved 2024-01-22.",
    "",
    "## How to read the plan",
    "",
    "- `reps.annual_quota_usd` is each rep's **annual** FY2025 bookings quota (ARR, Finance definition). It is not a quarterly number.",
    "- **Quarterly quota** = `annual_quota_usd / 4`. Quarters are fiscal quarters.",
    "- A rep **hit quota** for a quarter when bookings closed in that fiscal quarter are at least the quarterly quota.",
    `- **Pipeline coverage:** every rep must carry open pipeline of at least **${COVERAGE_MULTIPLE}x their quarterly quota**. Stale deals do not count.`,
    "",
    "## Quota register",
    "",
    "| Rep | Name | Team | Region | Annual quota (USD) | Quarterly quota (USD) |",
    "|---|---|---|---|---|---|",
  ];
  const fmt = (x: number) => Math.round(x).toLocaleString("en-US");
  for (const r of f.reps) lines.push(`| ${r.rep_id} | ${r.rep_name} | ${r.team} | ${r.region} | ${fmt(r.annual_quota_usd as number)} | ${fmt((r.annual_quota_usd as number) / 4)} |`);
  return lines.join("\n") + "\n";
}

export async function seedSales(opts: { writeDocs?: boolean } = {}): Promise<Record<string, number>> {
  const { frames, manifest } = build();
  await loadSchema("keyline", TABLES, frames, ["deals (deal_id)", "stage_history (deal_id)", "quotes (quote_id, quote_version)"]);
  if (opts.writeDocs) {
    const dir = path.join(process.cwd(), "content", "domains", "sales");
    fs.writeFileSync(path.join(dir, "docs", "08_quota_plan.md"), quotaPlanDoc(frames));
    fs.writeFileSync(path.join(dir, "trap_manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  }
  return Object.fromEntries(Object.entries(frames).map(([t, rows]) => [`keyline.${t}`, rows.length]));
}
