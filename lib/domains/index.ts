/**
 * Domain registry. Each industry with data brings its own Postgres schema, seed,
 * offline recognizers, semantic compiler, routing words, learnables and ladder.
 * The engine stays generic and asks the registry for the domain-specific parts.
 */
import type { Catalog } from "../engine/catalog";
import { compile as compileDrilling, type CompileContext, type CompileResult } from "../engine/compile";
import { RECOGNIZERS as DRILLING_RECOGNIZERS, type Recognizer } from "../engine/recognizers";
import { EXAMPLE_QUESTIONS, PERSONAS, UNANSWERABLE } from "../examples";
import type { ConflictResolution } from "../engine/types";
import { lending } from "./lending";
import { sales } from "./sales";

export interface Learnable { key: string; title: string; applies: RegExp; payloads: Record<string, unknown>[]; section: string; subject: string }

export interface LadderPlan {
  /** Documents added one rung at a time, ending with the one that conflicts. */
  order: string[];
  labels: Record<string, string>;
  /** Rungs after "Conflict resolved", each adding documents. */
  tail: { name: string; add: string[] }[];
  resolution: ConflictResolution;
  /** For the predict-then-reveal moment in Step 9. */
  dip: { term: string; first: string; second: string; resolve: string };
}

export interface DomainUi {
  examples: string[];
  unanswerable: string[];
  personas: [string, string][];
  placeholder: string;
  /** One line for the overview: the kind of meaning the data hides. */
  hook: string;
  tables: string;
}

export interface DomainModule {
  domain: string;
  schema: string;
  company: string;
  asOf: string;
  recognizers: Recognizer[];
  compile: (question: string, cat: Catalog, ctx: CompileContext) => CompileResult;
  sections: [string, RegExp][];
  entities: RegExp;
  /** Questions that exercise a concept, used by the health check to compare two definitions on sample data. */
  probes: Record<string, string>;
  learnables: Learnable[];
  /** Definition scope -> persona that asks with that scope. */
  scopePersona: Record<string, string>;
  /** Catalogue metric name -> concept keys it touches (links for the health check). */
  catalogLinks: Record<string, string[]>;
  ladder: LadderPlan;
  /** A table whose presence means the seed ran. */
  presentTable: string;
  llm: { describe: string; payloads: string };
  ui: DomainUi;
}

const drilling: DomainModule = {
  domain: "drilling",
  schema: "ridgeline",
  company: "Ridgeline Energy",
  asOf: "2024-09-30",
  recognizers: DRILLING_RECOGNIZERS,
  compile: compileDrilling,
  sections: [
    ["npt", /\bnpt\b|downtime|kick|stuck pipe|equipment failure|weather|responsib|under review|lost time|breakdown/],
    ["depth", /footage|feet|\bft\b|depth|\bmd\b|tvd|metres|meters|deepest|drilled/],
    ["cost", /cost|spend|mobili[sz]ation|per foot|\$/],
    ["sensors", /sensor|reading|alarm|hook ?load|standpipe|torque|\bgas\b/],
    ["wells", /\bwells?\b|status|field|spud|drilling now|currently drilling/],
    ["reporting", /report day|daily report|reports filed|days on|\bdays\b|\bday\b/],
    ["plans", /planned|plan\b|afe|target depth|longer than/],
    ["performance", /\brop\b|rate of penetration|bit/],
    ["data_quality", /duplicate|r-07/],
  ],
  entities: /\b[RW]-\d{2,3}(?:-(?:MB|ST\d))?\b/g,
  probes: {
    "metric.cost_per_foot": "What was the cost per foot of wellbore W-001-MB?",
    "term.downtime": "How many hours of downtime did the fleet have in total?",
  },
  learnables: [
    { key: "rule.depth_tolerance", title: "Compare converted depths with a tolerance", applies: /depth|td\b|planned/, payloads: [{ ft: 1 }, { ft: 10 }], section: "depth", subject: "daily_reports" },
    { key: "rule.distinct_report_days", title: "Count distinct report dates", applies: /days|reports? (filed|did)|longer than planned/, payloads: [{}], section: "reporting", subject: "daily_reports" },
    { key: "exception.duplicate_reports", title: "Dedupe daily reports on (rig, report date)", applies: /footage|feet|drilling hours|reports/, payloads: [{ keys: ["rig_id", "report_date"] }], section: "data_quality", subject: "daily_reports" },
    { key: "rule.report_day", title: "Report day starts at 06:00", applies: /day|q[1-4]|january|february|march|april|may|june|july|august|september/, payloads: [{ start_hour: 6 }], section: "reporting", subject: "events" },
  ],
  scopePersona: { finance: "finance_analyst", ops: "ops_manager" },
  catalogLinks: { downtime_hours: ["term.downtime"], cost_per_foot: ["metric.cost_per_foot"] },
  ladder: {
    order: ["glossary", "reporting_standard", "npt_manual", "sensor_guide", "finance_memo", "ops_memo"],
    labels: { glossary: "+ Glossary", reporting_standard: "+ Reporting standard", npt_manual: "+ NPT manual", sensor_guide: "+ Sensor guide", finance_memo: "+ Finance memo", ops_memo: "+ Ops memo (conflict)" },
    tail: [{ name: "+ Wiki / Slack", add: ["wiki"] }, { name: "+ Well plans", add: ["well_plans"] }],
    resolution: { key: "metric.cost_per_foot", mode: "branch", default_scope: "finance" },
    dip: { term: "cost per foot", first: "Finance memo", second: "Ops memo", resolve: "branching Finance vs Ops" },
  },
  presentTable: "sensor_readings",
  llm: {
    describe: "Ridgeline Energy's drilling database",
    payloads: `term.downtime {categories: [...]}, rule.report_day {start_hour: 6}, exception.metric_rigs {rigs: [...], factor: 3.28084}, metric.cost_per_foot {mobilisation: "exclude"|"include"} with scope finance|ops.`,
  },
  ui: {
    examples: EXAMPLE_QUESTIONS,
    unanswerable: UNANSWERABLE,
    personas: PERSONAS,
    placeholder: "Ask a question about Ridgeline's drilling data",
    hook: "that downtime counts only unplanned breakdowns, that the report day starts at 06:00, that rig R-07's March reports are duplicated, or that Finance and Ops define cost per foot differently",
    tables: "10 tables",
  },
};

export const DOMAINS: Record<string, DomainModule> = { drilling, lending, sales };
export const DEFAULT_DOMAIN = "drilling";

export const hasModule = (domain: string | null | undefined): domain is string => !!domain && domain in DOMAINS;
export const mod = (domain: string | null | undefined): DomainModule => DOMAINS[hasModule(domain) ? domain : DEFAULT_DOMAIN];

/** Compile with the catalog's domain compiler. */
export function compileFor(question: string, cat: Catalog, ctx: CompileContext): CompileResult {
  return mod(cat.domain).compile(question, cat, ctx);
}

/** Every recognizer key across domains, for lookups that only know a key. */
export function recognizerFor(domain: string, key: string | null | undefined): Recognizer | undefined {
  return key ? mod(domain).recognizers.find((r) => r.key === key) : undefined;
}
