/**
 * Document sections as subclasses. A document class (an RFQ, a daily report, a lock
 * confirmation) is made of sections, and each section has a job: what it is for, what
 * kind of content it holds, and which model items it states. Templates may spell a
 * section out in full; plain section names are expanded from industry archetypes.
 */
import type { ContextItem } from "./types";

export interface DocSection {
  id: string;
  name: string;
  purpose: string;
  /** Kinds of content: dates, amounts, parties, tables, narrative... */
  contains: string[];
  /** Model items this section states (concepts, fields, rules, metrics). */
  states: string[];
  required: boolean;
  order: number;
}

interface Archetype { match: RegExp; purpose: (s: string, doc: string) => string; contains: string[]; required?: boolean }

// Order matters: the first archetype whose pattern matches the section name wins.
const ARCHETYPES: Archetype[] = [
  { match: /\b(intro|introduction|purpose|background|overview|about)/i, purpose: (_, d) => `Sets the context for the ${d}: why it exists, who issued it and what it covers.`, contains: ["narrative", "issuer", "reference numbers"], required: true },
  { match: /\b(summary|executive|highlights|at a glance|abstract)/i, purpose: (_, d) => `The short version of the ${d}: the headline facts a reader needs first.`, contains: ["key figures", "narrative"], required: true },
  { match: /\b(scope of work|sow|scope|deliverables|work description|services)/i, purpose: () => "What is (and is not) to be delivered: tasks, deliverables, boundaries and acceptance.", contains: ["task list", "deliverables", "exclusions", "acceptance criteria"], required: true },
  { match: /\b(commercial|pricing|price|rates?|fees?|compensation|cost|budget|quot(e|ation)|payment|invoice|billing|tariff)/i, purpose: () => "The money: prices, rates, fees, payment terms and how amounts are calculated.", contains: ["amounts", "currency", "rate tables", "payment terms"], required: true },
  { match: /\b(insurance|insured|coverage requirements)/i, purpose: () => "The insurance each party must carry: types of cover, minimum limits and certificates.", contains: ["cover types", "limits", "certificates"] },
  { match: /\b(liabilit|indemn|hold harmless|knock[- ]?for[- ]?knock)/i, purpose: () => "Who bears which losses: liability caps, indemnities and the exclusions to them.", contains: ["clauses", "caps", "exclusions"], required: true },
  { match: /\b(t&cs?|terms(?! of reference)|conditions|legal|liabilit|indemn|warrant|insurance|termination|governing law|confidential)/i, purpose: () => "The binding terms: obligations, liability, insurance, termination and governing law.", contains: ["clauses", "obligations", "legal references"], required: true },
  { match: /\b(definitions?|glossary|terminology|abbreviations?|acronyms?)/i, purpose: (_, d) => `Fixes the meaning of terms as the ${d} uses them; overrides everyday meanings.`, contains: ["terms", "definitions"] },
  { match: /\b(parties|customer|client|vendor|supplier|contractor|borrower|counterpart|bidder|account)/i, purpose: () => "Who is involved: names, identifiers, roles and contact details of each party.", contains: ["names", "identifiers", "contacts"], required: true },
  { match: /\b(timeline|schedule|milestones?|dates?|deadline|due|period|calendar|timing|expir)/i, purpose: () => "When things happen: dates, deadlines, durations and milestones.", contains: ["dates", "durations", "milestones"] },
  { match: /\b(submission|instructions|bid|proposal format|response requirements|how to respond)/i, purpose: () => "How to respond: format, deadline, contacts and what a complete response must include.", contains: ["instructions", "deadline", "checklist"], required: true },
  { match: /\b(evaluation|criteria|scoring|selection|award)/i, purpose: () => "How responses or options are judged: criteria, weights and the decision rule.", contains: ["criteria", "weights", "scores"] },
  { match: /\b(safety|hse|health|environment|incident|well control|barrier)/i, purpose: () => "Health, safety and environment content: hazards, controls, incidents and required actions.", contains: ["incidents", "controls", "regulatory references"] },
  { match: /\b(compliance|regulat|audit|disclosure|policy|controls?)/i, purpose: () => "The regulatory and policy obligations it evidences, and how they were met.", contains: ["requirements", "evidence", "references"] },
  { match: /\b(technical|specification|specs?|requirements|design|equipment|configuration)/i, purpose: () => "The technical requirements and specifications that must be met.", contains: ["specifications", "tables", "standards"] },
  { match: /\b(risks?|hazards?|issues|concerns|threats)/i, purpose: () => "What could go wrong, how likely it is and how it is mitigated.", contains: ["risk register", "mitigations", "owners"] },
  { match: /\b(approval|approvals|sign[- ]?off|signatures?|authori[sz]ation|acknowledg|attestation|certification)/i, purpose: () => "Who approved it and when; without it the document is a draft.", contains: ["names", "roles", "signatures", "dates"], required: true },
  { match: /\b(roles|responsibilit|owners?|raci|accountab|contacts?|team|attendees|distribution)/i, purpose: () => "Who does what: owners, responsibilities and contacts.", contains: ["names", "roles", "contacts"] },
  { match: /\b(change log|revision|version|history|amendments?|changes)/i, purpose: () => "What changed between revisions, when and by whom; the latest revision is the authority.", contains: ["revision table", "dates", "authors"] },
  { match: /\b(exceptions?|exclusions?|waivers?|deviations?|carve[- ]?outs?)/i, purpose: () => "Cases where the normal rule does not apply, and who approved the exception.", contains: ["cases", "reasons", "approvers"] },
  { match: /\b(assumptions?|dependencies|constraints|prerequisites)/i, purpose: () => "What the document takes for granted; if an assumption fails, its conclusions may not hold.", contains: ["assumptions", "constraints"] },
  { match: /\b(findings|results|observations|outcomes?|analysis|conclusions?|diagnosis)/i, purpose: () => "What was found or measured, with the evidence behind it.", contains: ["findings", "figures", "evidence"] },
  { match: /\b(recommendations?|actions?|next steps|corrective|follow[- ]?up|plan|remediation)/i, purpose: () => "What should happen next: actions, owners and due dates.", contains: ["actions", "owners", "due dates"] },
  { match: /\b(root cause|cause|why)/i, purpose: () => "Why it happened: the underlying cause, not just the symptom.", contains: ["causes", "contributing factors"] },
  { match: /\b(lessons|learnings|retrospective)/i, purpose: () => "What to keep doing and what to change next time.", contains: ["lessons", "recommendations"] },
  { match: /\b(metrics?|kpis?|trend|variance|performance|scorecard|by segment|by branch|by rig|statistics|totals?)/i, purpose: () => "The numbers: measures, trends and variances against plan or prior periods.", contains: ["figures", "charts", "comparisons"] },
  { match: /\b(data sources?|lineage|inputs|methodology|method|calculation|formula|approach)/i, purpose: () => "Where the numbers come from and how they are calculated.", contains: ["sources", "formulas", "filters"] },
  { match: /\b(reconciliation|variance analysis|tie[- ]?out|balanc)/i, purpose: () => "Shows that figures agree across systems, and explains the differences.", contains: ["comparisons", "differences", "explanations"] },
  { match: /\b(status|progress|current|position|snapshot|pipeline)/i, purpose: () => "Where things stand right now, as of the document date.", contains: ["status values", "dates", "counts"] },
  { match: /\b(objectives?|goals?|targets?|plan|forecast|outlook|budget)/i, purpose: () => "What is aimed for: targets, plans and expected results.", contains: ["targets", "dates", "figures"] },
  { match: /\b(examples?|illustrations?|worked|case|scenarios?)/i, purpose: () => "Worked examples that show how the rules apply to real cases.", contains: ["examples", "figures"] },
  { match: /\b(appendix|appendices|attachments?|annex|exhibits?|schedules?|supporting)/i, purpose: () => "Supporting material referenced from the main body.", contains: ["tables", "attachments"] },
  { match: /\b(training|competenc|qualification|certification)/i, purpose: () => "The training and qualifications required, and who holds them.", contains: ["requirements", "records"] },
  { match: /\b(escalation|incident response|contingency|emergency)/i, purpose: () => "What to do when something goes wrong, and who to call.", contains: ["steps", "contacts", "thresholds"] },
  { match: /\b(location|site|address|coordinates|well identification|identification|header|reference)/i, purpose: (_, d) => `Identifies exactly what the ${d} is about: IDs, locations and reference numbers.`, contains: ["identifiers", "locations", "dates"], required: true },
  { match: /\b(loan|deal|contract|product|terms of the|property|collateral)/i, purpose: (s) => `The ${s.toLowerCase()} details the document is built around.`, contains: ["identifiers", "amounts", "terms"] },
  { match: /\b(decision|resolution|outcome)/i, purpose: () => "What was decided, by whom and on what basis.", contains: ["decision", "rationale", "approver"] },
  { match: /\b(notes?|comments?|remarks|narrative|thread|discussion)/i, purpose: () => "Free-text context. Lower authority than the structured sections.", contains: ["narrative"] },
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const tokens = (s: string) => (s.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !STOP.has(w));
const TOK = new WeakMap<ContextItem, string[]>();
const STOP = new Set(["with", "from", "that", "this", "each", "other", "details", "section", "information", "data", "summary", "notes", "record", "records", "report", "review", "total", "totals", "list", "type", "date", "dates"]);

/** Items a section states: the doc's own items, then concepts/fields/rules/metrics whose name shares a word with the section. */
function statesFor(name: string, doc: ContextItem, pool: ContextItem[], cap = 4): string[] {
  const want = new Set(tokens(name));
  if (!want.size) return [];
  const scored: [number, ContextItem][] = [];
  for (const it of pool) {
    if (it.id === doc.id || it.family === "document_class" || it.family === "role" || it.family === "process") continue;
    let w = TOK.get(it);
    if (!w) TOK.set(it, (w = tokens(`${it.label ?? it.name}`)));
    const hit = w.filter((x) => want.has(x) || want.has(x.replace(/s$/, ""))).length;
    if (hit) scored.push([hit / Math.max(w.length, 1) + (it.required ? 0.2 : 0) + (it.classification?.topic === doc.classification?.topic ? 0.3 : 0), it]);
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, cap).map(([, it]) => it.id);
}

/** Expand a document class's sections (names or partial objects) into full subclasses. */
export function expandSections(doc: ContextItem, raw: unknown, pool: ContextItem[]): DocSection[] {
  const list = Array.isArray(raw) ? raw : [];
  const docName = doc.name.toLowerCase();
  return list.map((r, i) => {
    const given = typeof r === "string" ? { name: r } : (r as Partial<DocSection> & { name: string });
    const name = String(given.name);
    const a = ARCHETYPES.find((x) => x.match.test(name));
    return {
      id: given.id ?? `${doc.id}#${slug(name)}`,
      name,
      purpose: given.purpose ?? (a ? a.purpose(name, docName) : `The ${name.toLowerCase()} part of the ${docName}.`),
      contains: given.contains?.length ? given.contains : a?.contains ?? ["narrative"],
      states: given.states?.length ? given.states : statesFor(name, doc, pool),
      required: given.required ?? (a?.required ?? i === 0),
      order: given.order ?? i + 1,
    };
  });
}

export const sectionsOf = (it: ContextItem): DocSection[] => (Array.isArray(it.spec?.sections) ? (it.spec!.sections as unknown[]).filter((s): s is DocSection => !!s && typeof s === "object" && "purpose" in s) : []);
