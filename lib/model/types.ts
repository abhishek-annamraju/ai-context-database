/**
 * The context database: the structured description of what an AI needs to know to read this
 * business correctly. Items are typed records grouped in extensible families; every item
 * carries where it came from, and optional dimensions (meaning, alternatives, scope,
 * importance, evidence, time, usage, learning) that are filled when they apply.
 */

export type ItemStatus = "draft" | "active" | "deprecated" | "superseded";
export type Criticality = "critical" | "high" | "medium" | "low";

export type OriginKind =
  | "template" | "focus_area" | "question" | "pinned" | "role" | "schema"
  | "evidence" | "inference" | "human" | "wis" | "import" | "extraction" | "feedback";
/** Why an item exists: a template entry, a Step 1 answer, a person, Wis, an import... */
export interface Origin { kind: OriginKind; ref?: string; note: string }

export type AlternativeRelation = "scoped_variant" | "equivalent" | "distinct" | "competing";
export type AlternativeStatus = "open" | "chosen" | "rejected" | "candidate";
/** One possible meaning of an item, as a structured record (not free text). */
export interface Alternative {
  id: string;
  label: string;
  definition: string;
  relation: AlternativeRelation;
  scope?: string;
  status: AlternativeStatus;
  reason?: string;
  sources?: string[];
}

export interface EvidenceRef {
  kind: "fragment" | "schema" | "document" | "file" | "human";
  ref: string;
  label: string;
  /** The exact passage, when there is one. */
  quote?: string;
  /** "direct" = stated in a source; "inferred" = derived. */
  directness: "direct" | "inferred";
  supports: boolean;
  authority?: string;
  owner?: string;
}

export interface ContextItem {
  // A. identity and classification
  id: string;
  family: string;
  subtype?: string;
  name: string;
  label?: string;
  description?: string;
  status: ItemStatus;
  owner?: string;
  criticality: Criticality;
  required: boolean;
  version: number;
  origins: Origin[];
  classification?: { domain?: string; category?: string; topic?: string; tags?: string[] };
  /** Fragment keys that file under this item (besides its own id). */
  keys?: string[];
  // B. meaning and interpretation
  meaning?: {
    definition?: string;
    synonyms?: string[];
    abbreviations?: string[];
    literal?: string;
    intended?: string;
    broader?: string[];
    narrower?: string[];
    related?: string[];
    examples?: string[];
    counterexamples?: string[];
    assumptions?: string[];
    misunderstandings?: string[];
  };
  // C. alternatives and ambiguity
  ambiguity?: {
    alternatives: Alternative[];
    question?: string;
    criteria?: string;
    resolution: "resolved" | "open" | "scoped" | "not_ambiguous";
    resolvedWith?: string;
    defaultScope?: string;
  };
  // D. scope and applicability
  scope?: {
    teams?: string[];
    roles?: string[];
    locations?: string[];
    products?: string[];
    entities?: string[];
    workflows?: string[];
    conditions?: string[];
    exclusions?: string[];
    effectiveFrom?: string;
    effectiveTo?: string;
    defaultScope?: string;
    inheritedFrom?: string;
  };
  // E. importance (stable). Query-specific relevance is computed at answer time, not stored here.
  importance?: { mandatory?: boolean; risk?: string; frequency?: "daily" | "weekly" | "monthly" | "rare"; impact?: string[]; areas?: string[] };
  // F. evidence and provenance (human-entered; source evidence is joined in at read time)
  evidence?: { sources?: EvidenceRef[]; verified?: { by: string; at: string }; gaps?: string[] };
  // G. time and freshness
  time?: { validFrom?: string; validUntil?: string; recordedAt?: string; lastVerified?: string; lastReviewed?: string; reviewEveryDays?: number; changeFrequency?: string; supersededBy?: string };
  // I. usage and retrieval guidance
  usage?: {
    questions?: string[];
    searchTerms?: string[];
    retrieveWith?: string[];
    applyWhen?: string[];
    ignoreWhen?: string[];
    clarifyWhen?: string[];
    abstainWhen?: string[];
    answerFormat?: string;
    citation?: boolean;
  };
  // J. learning and evolution
  learning?: { openQuestions?: string[]; feedback?: string[]; reviewTriggers?: string[]; patterns?: string[] };
  /** Family-specific structure: document sections, entity ID pattern, field unit, metric formula... */
  spec?: Record<string, unknown>;
}

export const LINK_KINDS = [
  "defines", "qualifies", "overrides", "applies_to", "derives_from", "conflicts_with",
  "supersedes", "related_to", "broader", "narrower", "part_of", "co_used", "states",
] as const;
export type ModelLinkKind = (typeof LINK_KINDS)[number];
// H. relationships and dependencies
export interface ModelLink { src: string; dst: string; kind: ModelLinkKind; scope?: string; status: "active" | "proposed"; note?: string; evidence?: string[] }

export interface ContextModel { domain: string; items: ContextItem[]; links: ModelLink[] }

export interface FamilySpec {
  id: string;
  label: string;
  singular: string;
  icon: string;
  tint: number;
  /** Where it shows: one of the six overview cards, or "more". */
  card: "concepts" | "documents" | "entities" | "fields" | "rules" | "metrics" | "more";
  blurb: string;
  /** Attributes that must be filled for the item to count as complete (dot paths). */
  required: string[];
  /** Family-specific spec fields, shown and edited in the drawer. */
  specFields: { key: string; label: string; kind: "text" | "list" | "pattern" }[];
}

/** Families are a registry, not a fixed list: a domain can add its own. */
export const FAMILIES: Record<string, FamilySpec> = {
  concept: { id: "concept", label: "Concepts & terminology", singular: "Concept", icon: "book", tint: 0, card: "concepts", blurb: "Business terms, what they mean here, and the alternative meanings in play.", required: ["meaning.definition", "owner"], specFields: [] },
  document_class: { id: "document_class", label: "Documents & information", singular: "Document class", icon: "file", tint: 1, card: "documents", blurb: "The kinds of documents your team relies on and how each is structured.", required: ["description", "owner", "spec.sections"], specFields: [{ key: "sections", label: "Sections", kind: "list" }, { key: "freshness_days", label: "Expected freshness (days)", kind: "text" }] },
  entity: { id: "entity", label: "Entities & identity", singular: "Entity", icon: "people", tint: 3, card: "entities", blurb: "The things your business tracks, how they are identified and how they relate.", required: ["description"], specFields: [{ key: "id_pattern", label: "ID pattern", kind: "pattern" }, { key: "example", label: "Example ID", kind: "text" }, { key: "table", label: "Main table", kind: "text" }] },
  field: { id: "field", label: "Data & fields", singular: "Field", icon: "database", tint: 2, card: "fields", blurb: "Standard field names, types and units, and the names they go by in your data.", required: ["spec.type"], specFields: [{ key: "type", label: "Type", kind: "text" }, { key: "unit", label: "Unit", kind: "text" }, { key: "alternatives", label: "Also known as", kind: "list" }] },
  rule: { id: "rule", label: "Rules & policies", singular: "Rule", icon: "shield", tint: 4, card: "rules", blurb: "Conventions, business rules, policies and exceptions that change how data is read.", required: ["spec.statement", "owner"], specFields: [{ key: "statement", label: "Statement", kind: "text" }] },
  metric: { id: "metric", label: "Metrics & calculations", singular: "Metric", icon: "chart", tint: 5, card: "metrics", blurb: "Key measures, how they are calculated and what they depend on.", required: ["spec.formula", "owner"], specFields: [{ key: "formula", label: "Formula", kind: "text" }, { key: "grain", label: "Grain", kind: "text" }, { key: "unit", label: "Unit", kind: "text" }] },
  process: { id: "process", label: "Processes & lifecycles", singular: "Process", icon: "compass", tint: 1, card: "more", blurb: "Workflows and the states things move through.", required: ["spec.states"], specFields: [{ key: "states", label: "States", kind: "list" }] },
  role: { id: "role", label: "Roles & authority", singular: "Role", icon: "users", tint: 3, card: "more", blurb: "Who asks, who owns, who approves.", required: ["description"], specFields: [] },
};
export const familyOf = (f: string): FamilySpec =>
  FAMILIES[f] ?? { id: f, label: f, singular: f, icon: "info", tint: 0, card: "more", blurb: "", required: [], specFields: [] };

/** The six overview cards, in order. */
export const CARDS = ["concept", "document_class", "entity", "field", "rule", "metric"] as const;

export const get = (o: unknown, path: string): unknown => path.split(".").reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined), o);
export const filled = (v: unknown) => (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && String(v).trim() !== "");
/** Required attributes still empty for this item. */
export const missingRequired = (it: ContextItem) => familyOf(it.family).required.filter((p) => !filled(get(it, p)));
