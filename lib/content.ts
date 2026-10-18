/** Loads domain packs, documents and the eval set from content/. Server-only. */
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";

export const CONTENT = path.join(process.cwd(), "content");

export interface Persona { id: string; name: string; description: string; keywords?: string[]; custom?: boolean }
export interface KeyTerm { term: string; synonyms: string[]; priority?: "high" | "medium" | "low" }
export interface AmbOption { id: string; label: string; definition: string; concept?: { key: string; payload: Record<string, unknown>; scope?: string } }
export interface AmbiguousTerm { term: string; question: string; options: AmbOption[] }
export interface CandidateQuestion { id: string; text: string; personas: string[]; terms: string[] }
export interface Subdomain { id: string; label: string; icon: string; personas: string[]; terms: string[]; questions: string[] }
export interface DocMeta { id: string; file: string; title: string; owner: string; kind: string; date?: string }
export interface MessinessConfig {
  as_of?: string;
  group_columns?: string[];
  /** Ratio a mis-unit group sits below the rest (3.28084 for metres vs feet, 1000 for thousands). */
  unit_factor?: number;
  unit_note?: string;
  freshness?: { table: string; key: string; status_col: string; active_values: string[]; max_age_days: number; last_seen_sql: string }[];
  rename_date_columns?: Record<string, string>;
}
export type ConnectorType = "mcp" | "jdbc" | "api" | "opcua" | "webhook" | "oauth" | "iam" | "git" | "upload";
export type SystemKind = "warehouse" | "app" | "live" | "erp" | "crm" | "drive" | "wiki" | "chat" | "repo" | "object_store" | "upload";
/** One thing inside a system: a table, a document, or an object that holds one of them. */
export interface SystemItem { table?: string; doc?: string; path?: string; size?: string; modified?: string; /** Live feeds: the column that orders the newest rows first. */ latest?: string }
/** A system the data or documents live in, and how it's connected. */
export interface SourceSystem {
  id: string;
  name: string;
  vendor: string;
  kind: SystemKind;
  owner: string;
  connector: { type: ConnectorType; label: string };
  status?: "connected" | "streaming";
  sync?: string;
  items: SystemItem[];
}

export interface DomainPack {
  domain: string;
  name: string;
  app_name: string;
  summary: string;
  keywords: string[];
  personas: Persona[];
  key_terms: KeyTerm[];
  ambiguous_terms: AmbiguousTerm[];
  candidate_questions: CandidateQuestion[];
  subdomains?: Subdomain[];
  extraction_hints?: Record<string, string>;
  fragment_types?: string[];
  documents: DocMeta[];
  database: string | null;
  messiness?: MessinessConfig;
  systems?: SourceSystem[];
  ladder?: string[];
  /** Set for the browser: how much source data the domain has (e.g. "6 tables"). */
  tables?: string;
}

export interface EvalQuestion {
  id: string;
  question: string;
  gold_sql: string | null;
  naive_sql: string | null;
  difficulty: "easy" | "medium" | "hard";
  needs_docs: string[];
  persona: string;
  answerable: boolean;
  did_you_mean?: string[];
  /** Set on load from the file the question came from. */
  domain: string;
}

const cache = new Map<string, unknown>();
function cached<T>(key: string, load: () => T): T {
  if (process.env.NODE_ENV !== "production" && !process.env.VITEST) return load();
  if (!cache.has(key)) cache.set(key, load());
  return cache.get(key) as T;
}

export function listDomains(): string[] {
  return cached("domains", () =>
    fs.readdirSync(path.join(CONTENT, "domains")).filter((d) => fs.existsSync(path.join(CONTENT, "domains", d, "domain_pack.yaml"))).sort(),
  );
}

/** A domain's starting context database (content/domains/<domain>/model.yaml), or null. */
export interface ModelTemplate {
  documents?: Record<string, unknown>[];
  entities?: Record<string, unknown>[];
  fields?: Record<string, unknown>[];
  rules?: Record<string, unknown>[];
  metrics?: Record<string, unknown>[];
  processes?: Record<string, unknown>[];
  concepts?: Record<string, unknown>[];
}
export function loadModelTemplate(domain: string): ModelTemplate | null {
  return cached(`model:${domain}`, () => {
    const p = path.join(CONTENT, "domains", domain, "model.yaml");
    if (!fs.existsSync(p)) return null;
    const t = YAML.parse(fs.readFileSync(p, "utf8"), { schema: "core" }) as ModelTemplate;
    // The industry library (content/domains/<domain>/model/<family>.yaml) extends the core
    // template; the core entries come first and win on a repeated id.
    for (const fam of MODEL_LIBRARY) {
      const lp = path.join(CONTENT, "domains", domain, "model", `${fam}.yaml`);
      if (!fs.existsSync(lp)) continue;
      const have = new Set((t[fam] ?? []).map((r) => String(r.id)));
      const rows = (YAML.parse(fs.readFileSync(lp, "utf8"), { schema: "core" }) ?? []) as Record<string, unknown>[];
      t[fam] = [...(t[fam] ?? []), ...rows.filter((r) => r && !have.has(String(r.id)) && (have.add(String(r.id)), true)).map((r) => ({ ...r, library: true }))];
    }
    return t;
  });
}
export const MODEL_LIBRARY = ["concepts", "documents", "entities", "fields", "rules", "metrics", "processes"] as const;

export function loadPack(domain: string): DomainPack {
  return cached(`pack:${domain}`, () => {
    const raw = YAML.parse(fs.readFileSync(path.join(CONTENT, "domains", domain, "domain_pack.yaml"), "utf8"), { schema: "core" });
    return { documents: [], database: null, ...raw } as DomainPack;
  });
}

/** Extra files that sit inside a Step 2 system: content/domains/<domain>/sources/<system>/**. */
export interface SourceFile { system: string; rel: string; bytes: number }
export function sourceFiles(domain: string): SourceFile[] {
  return cached(`sources:${domain}`, () => {
    const root = path.join(CONTENT, "domains", domain, "sources");
    if (!fs.existsSync(root)) return [];
    const out: SourceFile[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else {
          const [system, ...rest] = path.relative(root, p).split(path.sep);
          if (rest.length) out.push({ system, rel: rest.join("/"), bytes: fs.statSync(p).size });
        }
      }
    };
    walk(root);
    return out;
  });
}

/** Read one listed source file. Only files that `sourceFiles` lists can be read. */
export function readSourceBytes(domain: string, system: string, rel: string): Buffer | null {
  const f = sourceFiles(domain).find((x) => x.system === system && x.rel === rel);
  return f ? fs.readFileSync(path.join(CONTENT, "domains", domain, "sources", system, ...rel.split("/"))) : null;
}
export const readSourceFile = (domain: string, system: string, rel: string) => readSourceBytes(domain, system, rel)?.toString("utf8") ?? null;

export function docPath(domain: string, doc: DocMeta): string {
  return path.join(CONTENT, "domains", domain, doc.file);
}

export function readDoc(domain: string, docId: string): string {
  const pack = loadPack(domain);
  const doc = pack.documents.find((d) => d.id === docId);
  if (!doc) throw new Error(`unknown document ${docId}`);
  return fs.readFileSync(docPath(domain, doc), "utf8");
}

export function loadRules(domain = "drilling"): { id: number; name: string; table: string; description: string; explained_by: string[]; detect_sql: string }[] {
  return YAML.parse(fs.readFileSync(path.join(CONTENT, "domains", domain, "rules.yaml"), "utf8")).traps;
}

/** The eval set for a domain: content/eval/questions.yaml for drilling, content/domains/<d>/questions.yaml otherwise. */
export function questionsFile(domain = "drilling"): string {
  return domain === "drilling" ? path.join(CONTENT, "eval", "questions.yaml") : path.join(CONTENT, "domains", domain, "questions.yaml");
}

export function loadQuestions(domain = "drilling"): EvalQuestion[] {
  return cached(`questions:${domain}`, () => {
    const file = questionsFile(domain);
    if (!fs.existsSync(file)) return [];
    const raw = YAML.parse(fs.readFileSync(file, "utf8"));
    return (raw.questions as EvalQuestion[]).map((q) => ({ ...q, domain, answerable: q.answerable ?? true, needs_docs: q.needs_docs ?? [] }));
  });
}
