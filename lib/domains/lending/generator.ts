/**
 * Synthetic data for NorthStar Lending (mortgage origination), 2024-01-01 to 2024-09-30.
 *
 * A clean simulation of applications moving through the pipeline (locks, milestones,
 * fundings), then eight planted traps (content/domains/lending/rules.yaml). Fixed seed.
 */
import fs from "node:fs";
import path from "node:path";
import { Rng, round } from "../../sim/rng";
import { loadSchema, type Row, type TableSpec } from "../../sim/load";

export const SEED = 7;
export const AS_OF = "2024-09-30";
const DAYS = 274;
const DAY_MS = 86_400_000;
const START = Date.UTC(2024, 0, 1);
export const dateOf = (d: number) => new Date(START + d * DAY_MS).toISOString().slice(0, 10);
/** UTC timestamp for `hoursUtc` after midnight UTC of day d. */
const tsOf = (d: number, hoursUtc: number) => new Date(START + d * DAY_MS + Math.round(hoursUtc * 3600) * 1000).toISOString().slice(0, 19);
/** A time during the Eastern business day (08:00–22:00 ET), stored in UTC (ET = UTC−5 for reporting). */
const etHour = (rng: Rng) => 13 + rng.uniform(0, 14);

// Traps (authoritative descriptions: content/domains/lending/rules.yaml)
export const DUP_CHANNEL = "Broker";
export const DUP_MONTH = "2024-03";
export const THOUSANDS_BRANCHES = ["B-07", "B-08"] as const;
export const ALL_IN_INVESTORS = ["Atlas Capital", "Pinecrest Funding"] as const;
export const RENAME = { from: "Conventional 30", to: "Conventional 30 Fixed", date: "2024-05-01" };
export const STALE_DAYS = 45;
export const ET_OFFSET_HOURS = 5;
export const OFFICER_MONTHLY_MINIMUM = 2;

const BRANCHES: [string, string, string, string][] = [
  ["B-01", "Denver Central", "Mountain", "2015-03-01"],
  ["B-02", "Boulder", "Mountain", "2017-06-15"],
  ["B-03", "Phoenix", "Southwest", "2014-09-01"],
  ["B-04", "Tucson", "Southwest", "2019-02-01"],
  ["B-05", "Austin", "Texas", "2016-04-11"],
  ["B-06", "Dallas North", "Texas", "2018-08-20"],
  ["B-07", "Lakeside", "Midwest", "2023-07-01"],
  ["B-08", "Columbus", "Midwest", "2023-07-01"],
];
const BRANCH_WEIGHT = [1.3, 0.8, 1.2, 0.7, 1.1, 1.0, 0.8, 0.9];
const FIRST = ["Ava", "Ben", "Carla", "Dev", "Elena", "Femi", "Grace", "Hiro", "Isla", "Jon", "Kira", "Luis", "Maya", "Nate", "Omar", "Pia", "Quinn", "Rosa", "Sam", "Tara", "Uma", "Vic", "Wes", "Xena", "Yuri", "Zoe", "Abe", "Bea", "Cy", "Dana", "Eli", "Faye"];
const LAST = ["Alvarez", "Brooks", "Chen", "Diaz", "Ellis", "Foster", "Garcia", "Hughes", "Ito", "Jensen", "Khan", "Lopez", "Moore", "Nguyen", "Owens", "Patel"];
const CHANNELS: [string, number][] = [["Retail", 0.6], ["Broker", 0.28], ["Consumer Direct", 0.12]];
const PRODUCTS: [string, number][] = [["Conventional 30", 0.45], ["Conventional 15", 0.12], ["FHA", 0.18], ["VA", 0.1], ["Jumbo", 0.15]];
const INVESTORS: [string | null, number][] = [["Atlas Capital", 0.25], ["Pinecrest Funding", 0.15], ["Fannie Mae", 0.25], ["Freddie Mac", 0.15], [null, 0.2]];
const WITHDRAW_REASONS: [string, number][] = [["Rate shopping", 0.35], ["Borrower cancelled", 0.3], ["Property issue", 0.15], ["No response", 0.2]];
export const MILESTONES = ["Application", "Processing", "Underwriting", "Conditional Approval", "Clear to Close", "Funded"];

export const TABLES: TableSpec = {
  branches: [["branch_id", "text"], ["branch_name", "text"], ["region", "text"], ["opened_date", "date"], ["target_units", "integer"]],
  loan_officers: [["officer_id", "text"], ["officer_name", "text"], ["branch_id", "text"], ["hire_date", "date"], ["status", "text"]],
  applications: [
    ["app_id", "text"], ["borrower_ref", "text"], ["officer_id", "text"], ["branch_id", "text"], ["channel", "text"], ["product", "text"],
    ["loan_amount", "double precision"], ["fico", "integer"], ["ltv", "double precision"], ["app_date", "date"], ["status", "text"], ["withdraw_reason", "text"],
  ],
  rate_locks: [["lock_id", "text"], ["app_id", "text"], ["lock_seq", "integer"], ["lock_date", "date"], ["lock_days", "integer"], ["expiry_date", "date"], ["rate", "double precision"], ["lock_status", "text"]],
  milestones: [["app_id", "text"], ["milestone", "text"], ["entered_ts", "timestamp"]],
  fundings: [["app_id", "text"], ["funded_date", "date"], ["funded_amount", "double precision"], ["investor", "text"], ["gain_on_sale_usd", "double precision"], ["fee_income_usd", "double precision"], ["orig_cost_usd", "double precision"]],
};
export type Frames = Record<keyof typeof TABLES, Row[]>;

export interface Manifest {
  duplicatedApplications: number;
  thousandsRows: number;
  portfolioFundings: number;
  lockVersions: number;
  renamedApplications: number;
  allInFundings: number;
  staleInProcess: string[];
  milestonesAfterMidnightUtc: number;
}

export function simulate(seed = SEED): Frames {
  const rng = new Rng(seed);
  const f: Frames = { branches: [], loan_officers: [], applications: [], rate_locks: [], milestones: [], fundings: [] };
  const officersByBranch: Record<string, string[]> = {};
  let o = 101;
  for (const [id, name, region, opened] of BRANCHES) {
    f.branches.push({ branch_id: id, branch_name: name, region, opened_date: opened, target_units: 0 });
    officersByBranch[id] = [];
    for (let k = 0; k < 4; k++, o++) {
      const oid = `LO-${o}`;
      const departed = rng.next() < 0.08;
      f.loan_officers.push({ officer_id: oid, officer_name: `${FIRST[(o - 101) % FIRST.length]} ${LAST[(o * 7) % LAST.length]}`, branch_id: id, hire_date: dateOf(-rng.int(200, 2400)), status: departed ? "Departed" : "Active" });
      if (!departed) officersByBranch[id].push(oid);
    }
  }
  let a = 0, l = 0;
  for (let day = 0; day < DAYS; day++) {
    const dow = new Date(START + day * DAY_MS).getUTCDay();
    const n = rng.poisson(dow === 0 || dow === 6 ? 3 : 10);
    for (let k = 0; k < n; k++) {
      a++;
      const app_id = `A-${String(a).padStart(6, "0")}`;
      const bi = rng.weighted(BRANCHES.map((b, i) => [i, BRANCH_WEIGHT[i]] as const));
      const branch_id = BRANCHES[bi][0];
      const officer_id = rng.choice(officersByBranch[branch_id]);
      const channel = rng.weighted(CHANNELS);
      const product = rng.weighted(PRODUCTS);
      const amount = product === "Jumbo" ? rng.uniform(800_000, 1_600_000) : Math.max(90_000, rng.normal(350_000, 90_000));
      const loan_amount = round(amount / 500) * 500;
      const appH = etHour(rng);
      const app: Row = {
        app_id, borrower_ref: `BR-${String(10000 + a * 7).padStart(6, "0")}`, officer_id, branch_id, channel, product, loan_amount,
        fico: Math.round(Math.min(830, Math.max(580, rng.normal(735, 45)))), ltv: round(Math.min(97, Math.max(40, rng.normal(78, 10))), 1),
        app_date: dateOf(day), status: "In Process", withdraw_reason: null,
      };
      f.applications.push(app);
      const ms = (stage: number, d: number, h = etHour(rng)) => f.milestones.push({ app_id, milestone: MILESTONES[stage], entered_ts: tsOf(d, h) });
      ms(0, day, appH);

      const locked = rng.next() < 0.72;
      const lockDay = day + Math.round(rng.gamma(2, 4));
      const fundDay = day + Math.max(18, Math.round(rng.gamma(6, 6.5)));
      const r = rng.next();
      let outcome: "Funded" | "Withdrawn" | "Denied" | "In Process" = locked
        ? r < 0.83 ? "Funded" : r < 0.94 ? "Withdrawn" : "Denied"
        : r < 0.08 ? "Funded" : r < 0.56 ? "Withdrawn" : r < 0.8 ? "Denied" : "In Process";
      if (outcome === "Funded" && fundDay >= DAYS) outcome = "In Process";
      const endDay = outcome === "Withdrawn" || outcome === "Denied" ? day + rng.int(4, 30) : fundDay;
      if (endDay >= DAYS && outcome !== "Funded") outcome = "In Process";

      // milestones up to the outcome
      if (outcome === "Funded" || (outcome === "In Process" && locked)) {
        const span = fundDay - day;
        const stageDays = [day, day + 1 + rng.int(0, 2), day + Math.round(span * 0.25), day + Math.round(span * 0.55), fundDay - rng.int(2, 5), fundDay];
        for (let s = 1; s < 6; s++) if (stageDays[s] < DAYS && (s < 5 || outcome === "Funded")) ms(s, Math.max(stageDays[s - 1], stageDays[s]));
      } else if (outcome === "In Process") {
        const stop = rng.int(1, 3);
        for (let s = 1, d = day; s <= stop; s++) if ((d += rng.int(2, 6)) < DAYS) ms(s, d);
      } else {
        const stop = outcome === "Denied" ? rng.int(2, 4) : rng.int(1, 3);
        for (let s = 1; s <= stop && s < 5; s++) ms(s, Math.min(endDay, day + s * 2));
        f.milestones.push({ app_id, milestone: outcome, entered_ts: tsOf(endDay, etHour(rng)) });
      }
      app.status = outcome;
      if (outcome === "Withdrawn") app.withdraw_reason = rng.weighted(WITHDRAW_REASONS);

      // rate locks: every change is a new version row with a higher lock_seq
      if (locked && lockDay < DAYS) {
        l++;
        const lock_id = `L-${String(l).padStart(6, "0")}`;
        const lock_days = rng.weighted([[30, 0.45], [45, 0.35], [60, 0.2]] as const);
        const rate = round(rng.normal(product === "Jumbo" ? 7.15 : 6.9, 0.35), 3);
        let seq = 1, expiry = lockDay + lock_days;
        const row = (status: string, at: number) => f.rate_locks.push({ lock_id, app_id, lock_seq: seq++, lock_date: dateOf(lockDay), lock_days, expiry_date: dateOf(expiry), rate, lock_status: status, _at: at });
        row("Locked", lockDay);
        const closeDay = outcome === "Funded" ? fundDay : outcome === "In Process" ? DAYS : endDay;
        while (expiry < closeDay && (outcome === "Funded" || expiry < DAYS)) {
          const at = expiry - rng.int(0, 3);
          expiry += 15;
          row("Locked", at);
        }
        if (outcome === "Funded") row("Closed", fundDay);
        else if (outcome === "Withdrawn" || outcome === "Denied") row("Cancelled", Math.max(lockDay, endDay));
        else if (expiry < DAYS) row("Expired", expiry);
      }

      if (outcome === "Funded") {
        const investor = product === "Jumbo" ? rng.weighted([[null, 0.7], ["Atlas Capital", 0.3]] as const) : rng.weighted(INVESTORS);
        const fee = round(1200 + rng.uniform(0, 1300) + loan_amount * 0.0025, 2);
        const gainBase = investor === null ? 0 : round(loan_amount * Math.max(0.004, rng.normal(0.016, 0.004)), 2);
        const comp = channel === "Retail" ? 0.0035 : channel === "Broker" ? 0.009 : 0.001;
        f.fundings.push({
          app_id, funded_date: dateOf(fundDay), funded_amount: loan_amount, investor,
          gain_on_sale_usd: gainBase, fee_income_usd: fee, orig_cost_usd: round(1500 + rng.uniform(0, 2000) + loan_amount * comp, 2),
        });
      }
    }
  }
  // Annual funded-unit targets: set around the pace each branch is actually on, so some are behind and some ahead.
  const fundedBy: Record<string, number> = {};
  const appBranch = new Map(f.applications.map((x) => [x.app_id, x.branch_id as string]));
  for (const fu of f.fundings) fundedBy[appBranch.get(fu.app_id as string)!] = (fundedBy[appBranch.get(fu.app_id as string)!] ?? 0) + 1;
  const factors = [1.12, 0.9, 1.2, 0.95, 1.08, 0.88, 1.25, 0.92];
  f.branches.forEach((b, i) => (b.target_units = Math.round(((fundedBy[b.branch_id as string] ?? 0) * 12) / 9 * factors[i] / 5) * 5));
  for (const r of f.rate_locks) delete r._at;
  return f;
}

export function applyTraps(f: Frames): Manifest {
  // 1. The broker portal re-sent March broker applications: new app_id, identical content.
  const dup = f.applications.filter((x) => x.channel === DUP_CHANNEL && String(x.app_date).startsWith(DUP_MONTH));
  let next = f.applications.length;
  for (const x of dup) f.applications.push({ ...x, app_id: `A-${String(++next).padStart(6, "0")}` });
  // 2. The two branches on the legacy LOS record loan_amount in thousands of dollars.
  let thousands = 0;
  for (const x of f.applications) if ((THOUSANDS_BRANCHES as readonly string[]).includes(x.branch_id as string)) (x.loan_amount = round((x.loan_amount as number) / 1000, 1)), thousands++;
  // 5. Product renamed in the LOS on 2024-05-01.
  let renamed = 0;
  for (const x of f.applications) if (x.product === RENAME.from && String(x.app_date) >= RENAME.date) (x.product = RENAME.to), renamed++;
  const lastSeen = new Map<string, string>();
  for (const m of f.milestones) if (String(m.entered_ts) > (lastSeen.get(m.app_id as string) ?? "")) lastSeen.set(m.app_id as string, String(m.entered_ts));
  const cutoff = new Date(Date.parse(AS_OF) - STALE_DAYS * DAY_MS).toISOString().slice(0, 10);
  const stale = f.applications.filter((x) => x.status === "In Process" && (lastSeen.get(x.app_id as string) ?? "") < cutoff).map((x) => x.app_id as string);
  return {
    duplicatedApplications: dup.length,
    thousandsRows: thousands,
    portfolioFundings: f.fundings.filter((x) => x.investor === null).length,
    lockVersions: f.rate_locks.filter((x) => (x.lock_seq as number) > 1).length,
    renamedApplications: renamed,
    allInFundings: f.fundings.filter((x) => (ALL_IN_INVESTORS as readonly (string | null)[]).includes(x.investor as string | null)).length,
    staleInProcess: [...new Set(stale)].sort(),
    milestonesAfterMidnightUtc: f.milestones.filter((m) => Number(String(m.entered_ts).slice(11, 13)) < ET_OFFSET_HOURS).length,
  };
}

/** All-in investors: gain_on_sale_usd already contains the fee income (applied in simulate via build). */
function allInPricing(f: Frames) {
  for (const x of f.fundings) if ((ALL_IN_INVESTORS as readonly (string | null)[]).includes(x.investor as string | null)) x.gain_on_sale_usd = round((x.gain_on_sale_usd as number) + (x.fee_income_usd as number), 2);
}

export function build(seed = SEED): { frames: Frames; manifest: Manifest } {
  const frames = simulate(seed);
  allInPricing(frames);
  const manifest = applyTraps(frames);
  return { frames, manifest };
}

/** Document 8 is generated from the targets so it always matches the data. */
export function branchPlanDoc(f: Frames): string {
  const lines = [
    "# 2024 Branch Production Plan — NorthStar Lending",
    "",
    "Owner: Retail Lending Leadership. Approved 2024-01-08.",
    "",
    "## How to read the plan",
    "",
    "- `branches.target_units` is each branch's **annual** target of funded loans (units) for calendar 2024. It is not a year-to-date number.",
    "- **Target pace** for a period is the annual target pro-rated by months elapsed: through 2024-09-30 that is `target_units * 9 / 12`.",
    "- A branch is **behind plan** when its funded units year to date are below its target pace.",
    `- **Officer minimum:** every Active loan officer is expected to fund at least **${OFFICER_MONTHLY_MINIMUM} loans per calendar month**. Departed officers are excluded.`,
    "",
    "## Plan register",
    "",
    "| Branch | Name | Region | Annual target (units) | Target pace to 2024-09-30 |",
    "|---|---|---|---|---|",
  ];
  for (const b of f.branches) lines.push(`| ${b.branch_id} | ${b.branch_name} | ${b.region} | ${b.target_units} | ${round(((b.target_units as number) * 9) / 12, 2)} |`);
  return lines.join("\n") + "\n";
}

export async function seedLending(opts: { writeDocs?: boolean } = {}): Promise<Record<string, number>> {
  const { frames, manifest } = build();
  await loadSchema("northstar", TABLES, frames, ["applications (app_id)", "rate_locks (app_id, lock_seq)", "milestones (app_id, milestone)", "fundings (app_id)"]);
  if (opts.writeDocs) {
    const dir = path.join(process.cwd(), "content", "domains", "lending");
    fs.writeFileSync(path.join(dir, "docs", "08_branch_production_plan.md"), branchPlanDoc(frames));
    fs.writeFileSync(path.join(dir, "trap_manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  }
  return Object.fromEntries(Object.entries(frames).map(([t, rows]) => [`northstar.${t}`, rows.length]));
}
