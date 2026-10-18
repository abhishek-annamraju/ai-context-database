/**
 * Industry defaults for every dimension of an item. A new model must read as complete from
 * the start: what the template and Step 1 left blank is filled with the industry-standard
 * default for that kind of item, so no item lacks a definition, an owner, a scope or usage
 * guidance. Defaults never overwrite what is already set, and they are marked as defaults
 * (template origin, evidence gap) so documents can refine them later.
 */
import type { DomainPack } from "../content";
import { familyOf, type ContextItem, type ContextModel, type Criticality } from "./types";

interface Ctx {
  pack: DomainPack;
  now: string;
  personaName: (id?: string) => string | undefined;
  /** False for items a person or Wis adds later: their definition stays theirs to write. */
  industry?: boolean;
}

const empty = (v: unknown) => v === undefined || v === null || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && !v.length);
const fill = <T extends object, K extends keyof T>(o: T, k: K, v: T[K] | undefined) => {
  if (empty(o[k]) && !empty(v)) o[k] = v as T[K];
};
const uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x && !!x.trim()))];
const lower = (s: string) => (/^[A-Z0-9]{2,}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const words = (s: string) => s.replace(/[_/&()-]+/g, " ").split(/\s+/).filter(Boolean);
const MINOR = new Set(["of", "and", "the", "per", "to", "for", "in", "on", "by", "at", "vs", "a", "an", "or", "with"]);
/** Initials of a multi-word name (Cost per foot -> CPF), when it has two to five significant words. */
const acronym = (name: string) => {
  const w = words(name).filter((x) => !MINOR.has(x.toLowerCase()) && /^[a-z]/i.test(x));
  return w.length >= 2 && w.length <= 5 ? w.map((x) => x[0].toUpperCase()).join("") : undefined;
};
const REVIEW_DAYS: Record<Criticality, number> = { critical: 90, high: 180, medium: 365, low: 730 };
const RISK: Record<Criticality, string> = {
  critical: "Wrong or missing, it directly misleads operational or financial decisions.",
  high: "Errors would distort key reports and the decisions taken from them.",
  medium: "Errors would cause confusion or rework in some answers.",
  low: "Background context; errors have limited impact.",
};

export function withDefaults(it: ContextItem, model: ContextModel, { pack, now, personaName, industry = true }: Ctx): ContextItem {
  const fam = familyOf(it.family);
  const name = it.name;
  const lname = lower(name);
  const spec = (it.spec ??= {});
  const sd = (pack.subdomains ?? []).find((s) => s.id === it.classification?.topic || it.importance?.areas?.includes(s.id))
    ?? (pack.subdomains ?? []).find((s) => s.terms.some((t) => [name, it.label, ...(it.meaning?.synonyms ?? [])].some((x) => x && x.toLowerCase().includes(t.toLowerCase()))));
  const topicLabel = sd?.label ?? pack.name;
  const byId = (id: string) => model.items.find((i) => i.id === id);
  const linked = model.links.filter((l) => l.src === it.id || l.dst === it.id).map((l) => byId(l.src === it.id ? l.dst : l.src)).filter((x): x is ContextItem => !!x);
  const linkedNames = uniq(linked.map((x) => x.name)).slice(0, 6);
  const entities = uniq([
    ...linked.filter((x) => x.family === "entity").map((x) => x.name),
    typeof spec.entity === "string" ? byId(spec.entity)?.name : undefined,
    it.family === "entity" ? name : undefined,
  ]);
  const str = (k: string) => (spec[k] === undefined || spec[k] === null ? "" : String(spec[k]));
  const unit = str("unit"), grain = str("grain"), formula = str("formula"), statement = str("statement"), type = str("type");
  const states = (spec.states as string[] | undefined) ?? [];
  const alts = ((spec.columns as string[] | undefined) ?? []).filter((c) => c !== name);
  const persona = pack.personas.find((p) => p.name === name);

  // A. identity
  const chosen = it.ambiguity?.alternatives.find((a) => a.status === "chosen");
  const definition = it.meaning?.definition
    ?? (chosen ? chosen.definition : undefined)
    ?? (it.ambiguity?.alternatives.length
      ? `Used in more than one sense: ${it.ambiguity.alternatives.map((a) => `${a.label} (${lower(a.definition.replace(/\.$/, ""))})`).join("; or ")}. Until one is chosen, answers say which sense they use.`
      : undefined)
    ?? it.description
    ?? ({
      rule: statement || undefined,
      metric: formula ? `${name}: ${formula}${grain ? `, per ${grain}` : ""}.` : undefined,
      process: states.length ? `The ${lname} moves through ${states.join(" → ")}.` : undefined,
      field: `${name.replace(/_/g, " ")}${unit ? ` in ${unit}` : ""}${entities[0] ? `, recorded for each ${lower(entities[0])}` : ""}.`,
      role: persona?.description,
    } as Record<string, string | undefined>)[it.family]
    ?? `${name}, as the term is used in ${lower(pack.name)}${sd ? ` (${lower(sd.label)})` : ""}.`;
  it.meaning ??= {};
  if (industry || it.meaning.definition || it.description || it.family !== "concept") {
    fill(it.meaning, "definition", definition);
    fill(it, "description", definition);
  }
  fill(it, "label", it.family === "field" ? name.replace(/_/g, " ") : name);
  const ownerRole = sd?.personas[0] ?? pack.personas[0]?.id;
  fill(it, "owner", it.family === "role" ? name : personaName(ownerRole));
  it.classification ??= {};
  fill(it.classification, "domain", pack.domain);
  fill(it.classification, "category", fam.singular.toLowerCase());
  fill(it.classification, "topic", sd?.id ?? "general");
  fill(it.classification, "tags", uniq([fam.singular.toLowerCase(), sd?.label, it.subtype && it.subtype !== "term" ? it.subtype.replace(/_/g, " ") : undefined, `${it.criticality} criticality`, industry ? "industry default" : "added later"]));

  // B. meaning
  const m = it.meaning;
  const famText: Record<string, { syn: string[]; literal: string; examples: string[]; counter: string[]; assume: string[]; misread: string[] }> = {
    concept: {
      syn: [lname],
      literal: `"${name}" as it appears in reports, data and conversation.`,
      examples: [`A question that uses it: "How did ${lname} change this quarter?"`],
      counter: [`A figure labelled "${name}" that was worked out under another team's definition without saying so.`],
      assume: [`Means the same for every team unless a scoped meaning is recorded under Meanings.`],
      misread: [`Assuming every team, system and report uses "${lname}" in exactly the same way.`],
    },
    document_class: {
      syn: [`${lname} document`],
      literal: `A document titled or filed as "${name}".`,
      examples: [`The latest approved ${lname}${it.owner ? `, issued by the ${it.owner}` : ""}.`],
      counter: [`A draft, superseded or unofficial copy of the ${lname}.`],
      assume: ["The latest approved revision is the authority; earlier revisions are kept as history.", ...(spec.freshness_days ? [`It is expected to be refreshed at least every ${spec.freshness_days} days.`] : [])],
      misread: [`Treating informal notes or chat about the ${lname} as the document itself.`],
    },
    entity: {
      syn: [`${lname} record`, `${lname} ID`],
      literal: `A ${lname} record${spec.example ? `, identified like ${spec.example}` : ""}.`,
      examples: spec.example ? [`${name} ${spec.example}`] : [`One ${lname} in the system of record.`],
      counter: [spec.id_pattern ? `An identifier that doesn't match ${spec.id_pattern} is not a valid ${lname} ID (often a typo or a legacy format).` : `A free-text name used in place of the ${lname} ID.`],
      assume: [`Each ${lname} has one current ID; renamed or merged records keep their history.`],
      misread: [`Joining or counting on display names instead of the ${lname} ID.`],
    },
    field: {
      syn: alts.length ? alts : [name.replace(/_/g, " ")],
      literal: `The column ${name}${unit ? ` (in ${unit})` : ""}.`,
      examples: [`${name} = ${spec.example ?? (type === "date" ? now : type === "category" ? ((spec.allowed_values as string[] | undefined)?.[0] ?? "…") : "…")}${unit && !String(m.examples?.[0] ?? "").includes(unit) ? ` ${unit}` : ""}`],
      counter: [unit ? `A value stored in another unit than ${unit} without conversion.` : `A free-text value where a ${type || "typed"} value is expected.`],
      assume: [`Stored as ${type || "a value"}${unit ? ` in ${unit}` : ""}; the other names it goes by are listed under "Also known as".`],
      misread: [alts.length ? `Treating ${alts[0]} and ${name} as different measures.` : `Mixing values captured at different points in the process.`],
    },
    rule: {
      syn: [`${lname} rule`],
      literal: statement || name,
      examples: [`When a question touches ${linkedNames.slice(0, 2).map(lower).join(" or ") || lower(topicLabel)}, the answer applies "${name}".`],
      counter: ["A case your company lists as an explicit exception to this rule."],
      assume: ["Applies company-wide unless a team-specific exception is recorded."],
      misread: [it.subtype === "data_quality" ? "Silently dropping records that break it instead of flagging them." : "Treating it as a guideline rather than a requirement."],
    },
    metric: {
      syn: [`${lname} KPI`],
      literal: `${name} = ${formula || "…"}`,
      examples: [`${name} for one ${grain || "period"}${unit ? `, reported in ${unit}` : ""}.`],
      counter: [`A ${lname} worked out over another grain${grain ? ` (not per ${grain})` : ""} or another period.`],
      assume: [`Inputs are taken for the same ${grain || "grain"} and the same period.`, ...(spec.direction ? [{ higher_is_better: "Higher is better.", lower_is_better: "Lower is better.", target_band: "Best when inside its target band." }[String(spec.direction)] ?? ""] : [])].filter(Boolean),
      misread: [/÷|\/| per | ratio|rate/i.test(`${formula} ${name}`) ? `Averaging pre-computed ${lname} values instead of recomputing from the summed inputs.` : "Comparing values built with different filters or time windows."],
    },
    process: {
      syn: [`${lname} workflow`],
      literal: states.length ? states.join(" → ") : name,
      examples: states.length > 1 ? [`A record moving from ${states[0]} to ${states[1]}.`] : [`One run of the ${lname}.`],
      counter: ["A record shown in two states at once."],
      assume: ["A record is in exactly one state at a time, and moves forward unless reopened."],
      misread: ["Reading the latest status without checking when it was last updated."],
    },
    role: {
      syn: persona?.keywords?.slice(0, 2) ?? [lname],
      literal: name,
      examples: persona?.keywords?.length ? [`Asks about ${persona.keywords.slice(0, 3).join(", ")}.`] : [`A ${lname} asking a question.`],
      counter: ["Someone acting outside this role's authority."],
      assume: ["Owns and approves the items assigned to them."],
      misread: ["Assuming the role's view applies to every team."],
    },
  };
  const ft = famText[it.family] ?? famText.concept;
  fill(m, "synonyms", ft.syn);
  fill(m, "abbreviations", it.family === "field" ? undefined : uniq([acronym(name)]));
  fill(m, "literal", ft.literal);
  fill(m, "intended", m.definition);
  fill(m, "examples", ft.examples);
  fill(m, "counterexamples", ft.counter);
  fill(m, "assumptions", ft.assume);
  fill(m, "misunderstandings", ft.misread);
  fill(m, "related", linkedNames);

  // D. scope
  const roles = uniq([it.owner, ...(sd?.personas ?? []).map((p) => personaName(p))]);
  it.scope ??= {};
  const sc = it.scope;
  fill(sc, "teams", uniq(roles.map((r) => r.replace(/ (Analyst|Manager|Lead|Engineer|Leader)$/, "")).map((r) => `${r} team`)));
  fill(sc, "roles", roles);
  fill(sc, "locations", ["All sites and regions"]);
  fill(sc, "products", ["All"]);
  fill(sc, "entities", entities);
  fill(sc, "workflows", [topicLabel]);
  fill(sc, "conditions", [({
    concept: "Unless a team-specific meaning is recorded",
    document_class: "The latest approved revision",
    entity: "Active and historical records",
    field: `Whenever ${name} is present in a source`,
    rule: "Whenever the data it governs is used in an answer",
    metric: grain ? `Calculated per ${grain}` : "Calculated for the period asked about",
    process: "Every record of this kind",
    role: "Within the role's authority",
  } as Record<string, string>)[it.family] ?? "Always"]);
  fill(sc, "exclusions", ["Test, training and sandbox records"]);
  fill(sc, "effectiveFrom", now);
  fill(sc, "defaultScope", "Company-wide");

  // E. importance
  it.importance ??= {};
  const imp = it.importance;
  if (imp.mandatory === undefined) imp.mandatory = it.required || it.criticality === "critical";
  fill(imp, "risk", RISK[it.criticality]);
  const fresh = Number(spec.freshness_days) || 0;
  fill(imp, "frequency", it.family === "document_class" ? (fresh && fresh <= 1 ? "daily" : fresh && fresh <= 7 ? "weekly" : fresh && fresh <= 31 ? "monthly" : "rare") : ({ field: "daily", entity: "daily", metric: "weekly", concept: "weekly", rule: "monthly", process: "weekly", role: "monthly" } as const)[it.family as "field"] ?? "monthly");
  fill(imp, "impact", uniq([topicLabel, ({ concept: "How questions are interpreted", document_class: "Which source is the authority", entity: "Joins, counts and identity", field: "Data quality and units", rule: "Consistency and compliance", metric: "Reports and KPIs", process: "Status and workflow questions", role: "Ownership and approvals" } as Record<string, string>)[it.family]]));
  fill(imp, "areas", sd ? [sd.id] : undefined);

  // F. evidence (only the gap: real evidence is joined in at read time)
  it.evidence ??= {};
  fill(it.evidence, "gaps", [industry ? "No company document states it yet: this is the industry default until your sources confirm or refine it." : "No source states it yet: add one, or mark it verified by a person."]);

  // G. time
  it.time ??= {};
  fill(it.time, "recordedAt", now);
  fill(it.time, "validFrom", now);
  fill(it.time, "lastReviewed", now);
  fill(it.time, "reviewEveryDays", fresh || REVIEW_DAYS[it.criticality]);
  fill(it.time, "changeFrequency", ({
    concept: "Rarely: follows industry usage",
    document_class: fresh ? `Revised about every ${fresh} days` : "When the process changes",
    entity: "Stable",
    field: "Stable; changes with system upgrades",
    rule: "When policy or regulation changes",
    metric: "When the definition is re-agreed (typically yearly)",
    process: "When the workflow changes",
    role: "When the organisation changes",
  } as Record<string, string>)[it.family] ?? "Rarely");

  // I. usage
  it.usage ??= {};
  const u = it.usage;
  u.searchTerms = uniq([...(u.searchTerms ?? []), lname, ...(m.synonyms ?? []), ...(m.abbreviations ?? [])]);
  fill(u, "retrieveWith", [...linkedNames]);
  fill(u, "applyWhen", [`The question mentions ${it.family === "field" ? name.replace(/_/g, " ") : lname} or one of its synonyms`, ...(it.family === "rule" ? ["The answer uses the data it governs"] : it.family === "metric" ? ["The question asks how much, how fast or how well"] : [])]);
  fill(u, "ignoreWhen", [({
    concept: "The word is used in its everyday sense, not as the business term",
    document_class: "The question is about live data, not what a document says",
    entity: "The question is about another kind of record with a similar name",
    field: "The question is about another entity that has a similarly named field",
    rule: "A documented exception for this team or case applies",
    metric: "The question asks for the underlying records rather than the measure",
    process: "The question is about a different workflow",
    role: "The question doesn't depend on who is asking",
  } as Record<string, string>)[it.family] ?? "It isn't relevant to the question"]);
  fill(u, "clarifyWhen", [({
    concept: "It isn't clear which team's meaning applies",
    document_class: "More than one revision could apply",
    entity: "Two records share the same display name",
    field: "The unit isn't stated and alternatives exist",
    rule: "It isn't clear whether an exception applies",
    metric: "The period or grain isn't stated",
    process: "It isn't clear which stage the question means",
    role: "It isn't clear who is asking",
  } as Record<string, string>)[it.family] ?? "The question is ambiguous"]);
  fill(u, "abstainWhen", ["No source in this workspace states a value for it"]);
  fill(u, "answerFormat", ({
    concept: "Use the agreed meaning and say which one when more than one exists.",
    document_class: "Cite the document, section and revision date.",
    entity: "Name the record by its ID and display name.",
    field: unit ? `Give the value in ${unit}, with the record it belongs to.` : "Give the value with the record it belongs to.",
    rule: "State the rule applied and cite where it comes from.",
    metric: `Give the value${unit ? ` in ${unit}` : ""}, the grain${grain ? ` (${grain})` : ""}, the period and the formula used.`,
    process: "Give the current state and when it was entered.",
    role: "Tailor the answer to this role's view.",
  } as Record<string, string>)[it.family] ?? "Answer plainly and cite the source.");
  if (u.citation === undefined) u.citation = true;

  // J. learning
  it.learning ??= {};
  fill(it.learning, "reviewTriggers", ["A new document defines or uses it differently", "A correction in Step 8 touches it", "The industry standard or a regulation changes"]);
  if (["concept", "rule", "metric"].includes(it.family)) fill(it.learning, "openQuestions", [`Does your company use the industry ${fam.singular.toLowerCase()} as it stands, or with its own qualifications?`]);
  return it;
}
