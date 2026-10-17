/**
 * Step 6 - classify a question and pick a store + section.
 *   metric      aggregates            -> structured store, definitions
 *   lookup      a value for an entity -> structured store, value lists
 *   rule_check  is / are / which ... currently, over plan, in alarm -> graph walk
 *   fuzzy       anything else         -> text search
 */
import { parsePeriod } from "./compile";

export type QuestionClass = "metric" | "lookup" | "rule_check" | "fuzzy";
export type Store = "definitions" | "value_lists" | "graph" | "text";

export interface Route {
  class: QuestionClass;
  store: Store;
  sections: string[];
  temporal: boolean;
  entities: string[];
  reason: string;
}

const SECTION_WORDS: [string, RegExp][] = [
  ["npt", /\bnpt\b|downtime|kick|stuck pipe|equipment failure|weather|responsib|under review|lost time|breakdown/],
  ["depth", /footage|feet|\bft\b|depth|\bmd\b|tvd|metres|meters|deepest|drilled/],
  ["cost", /cost|spend|mobili[sz]ation|per foot|\$/],
  ["sensors", /sensor|reading|alarm|hook ?load|standpipe|torque|\bgas\b/],
  ["wells", /\bwells?\b|status|field|spud|drilling now|currently drilling/],
  ["reporting", /report day|daily report|reports filed|days on|\bdays\b|\bday\b/],
  ["plans", /planned|plan\b|afe|target depth|longer than/],
  ["performance", /\brop\b|rate of penetration|bit/],
  ["data_quality", /duplicate|r-07/],
];

export function route(question: string): Route {
  const t = question.toLowerCase();
  const sections = SECTION_WORDS.filter(([, re]) => re.test(t)).map(([s]) => s);
  const temporal = !!parsePeriod(t) || /report day|per day|each day/.test(t);
  if (temporal && !sections.includes("reporting")) sections.push("reporting");
  const entities = [...new Set(t.toUpperCase().match(/\b[RW]-\d{2,3}(?:-(?:MB|ST\d))?\b/g) ?? [])];
  let cls: QuestionClass;
  let reason: string;
  if (/currently|right now|in alarm|over plan|longer than planned|not (yet )?reached|still|no valid|stale/.test(t)) {
    cls = "rule_check";
    reason = "asks whether entities satisfy a business rule";
  } else if (/how many|total|average|sum|percentage|percent|cost per|by rig|by contractor|each|per |most|highest|lowest|break down/.test(t)) {
    cls = "metric";
    reason = "aggregates a measure";
  } else if (/latest|what (is|was) the|which/.test(t) && entities.length) {
    cls = "lookup";
    reason = "looks up a value for a named entity";
  } else {
    cls = "fuzzy";
    reason = "no clear shape; search text";
  }
  const store: Store = { metric: "definitions", lookup: "value_lists", rule_check: "graph", fuzzy: "text" }[cls] as Store;
  return { class: cls, store, sections, temporal, entities, reason };
}
