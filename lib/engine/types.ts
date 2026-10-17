export const FRAGMENT_TYPES = ["definition", "rule", "mapping", "value_set", "exception", "tribal_fact", "learned_rule"] as const;
export type FragmentType = (typeof FRAGMENT_TYPES)[number];

export const LINK_KINDS = ["defines", "applies_to", "derived_from", "conflicts_with", "co_used", "supersedes", "branch_of"] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

export type Tier = "front_of_mind" | "dormant" | "on_probation" | "archived";
export type Status = "active" | "pending" | "rejected" | "superseded";

export interface Fragment {
  id: string;
  type: FragmentType;
  section: string;
  subject: string;
  key: string | null;
  title: string;
  original_text: string;
  lean_text: string;
  use_lean: boolean;
  payload: Record<string, unknown>;
  source_id: string;
  source_span: { doc: string; start: number; end: number } | null;
  owner: string;
  trust_grade: "A" | "B" | "C" | "D" | "E" | "F";
  confidence: number;
  scope: string | null;
  valid_from: string | null;
  valid_to: string | null;
  version: number;
  status: Status;
  established: number;
  fresh: number;
  tier: Tier;
  use_count: number;
  last_used_at: string | null;
}

export interface Link {
  src: string;
  dst: string;
  kind: LinkKind;
  strength: number;
}

export interface ConflictResolution {
  key: string; // concept key, e.g. metric.cost_per_foot
  mode: "branch" | "prefer";
  prefer?: string; // fragment id when mode = prefer
  default_scope?: string | null; // scope used when the question gives no signal
}

export const textOf = (f: Pick<Fragment, "use_lean" | "lean_text" | "original_text">) => (f.use_lean ? f.lean_text : f.original_text);

/** Rough token estimate (chars / 4) used for "tokens saved" and "tokens sent" figures. */
export const tokens = (s: string) => Math.ceil(s.length / 4);
