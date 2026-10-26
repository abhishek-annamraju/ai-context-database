/**
 * The evaluation set: four questions per persona and the four "I don't know" cases. Each is tagged
 * with the traps it exercises and has an expected outcome a checker can grade without reading
 * prose: findings it must state, the exact set of deals or people, a number, a verdict, or an
 * abstention with the right owner.
 */
import type { Answer } from "./answer";
import type { Role } from "./roles";
import type { TrapId } from "./traps";

export interface Gold {
  keys?: string[];
  ids?: string[];
  number?: number;
  verdict?: string;
  /** Must say "I don't know" about this topic and name this owner. */
  abstain?: { topic: string; owner: string };
}
export interface Question {
  id: string;
  persona: Role | "any";
  text: string;
  traps: TrapId[];
  gold: Gold;
  /** The account a rep question is about, unless the asker names another. */
  account?: string;
  /** Words that route a typed question here. */
  match: RegExp[];
}

export const QUESTIONS: Question[] = [
  // ---- Rep (Alex Abara)
  { id: "rep-1", persona: "rep", text: "What changed in Orbitline this week?", traps: ["T1", "T2"], account: "acc-orbitline",
    gold: { keys: ["change:OPP-101:stage", "change:OPP-101:discount", "T1:OPP-101", "T2:OPP-101"] }, match: [/what('s| has)? (changed|new)|this week|latest|update/] },
  { id: "rep-2", persona: "rep", text: "Who do I still need to win over?", traps: ["T1", "T2"], account: "acc-orbitline",
    gold: { keys: ["stakeholder:procurement", "stakeholder:legal", "stakeholder:keyline-cfo"] }, match: [/win over|stakeholder|convince|who (still )?(needs|has) to|who do i (still )?need/] },
  { id: "rep-3", persona: "rep", text: "Draft my follow-up.", traps: ["T1", "T2"], account: "acc-orbitline",
    gold: { keys: ["draft:date-2025-11-15", "draft:no-unapproved-price"] }, match: [/draft|follow[- ]?up|write (an |the |my )?email/] },
  { id: "rep-4", persona: "rep", text: "Is my 32% discount OK?", traps: ["T2"], account: "acc-orbitline",
    gold: { verdict: "needs-cfo" }, match: [/discount|% ?off|\d+ ?%/] },
  // ---- Manager (Mo Marsh)
  { id: "mgr-1", persona: "manager", text: "Which Commit deals are at risk?", traps: ["T1", "T2", "T3"],
    gold: { ids: ["OPP-101", "OPP-102"] }, match: [/commit.*risk|risk.*commit/] },
  { id: "mgr-2", persona: "manager", text: "Who needs coaching before Thursday's call?", traps: ["T1", "T2", "T3", "T4", "T6", "T9", "T10"],
    gold: { ids: ["u-alex", "u-bri", "u-cam"] }, match: [/coach/] },
  { id: "mgr-3", persona: "manager", text: "Which deals lack an economic buyer?", traps: ["T3"],
    gold: { ids: ["OPP-102"] }, match: [/economic buyer|\beb\b/] },
  { id: "mgr-4", persona: "manager", text: "What changed since last week's submission?", traps: ["T1", "T4", "T9"],
    gold: { keys: ["snap:u-alex:commit-up", "T9:u-alex", "change:OPP-101:stage", "change:OPP-101:discount", "T4:OPP-106", "T4:OPP-107", "T1:OPP-101"] }, match: [/since last week|last week'?s|submission|week over week/] },
  // ---- RevOps (Rae Lind)
  { id: "ops-1", persona: "revops", text: "How much pipeline is real after de-duplication?", traps: ["T4", "T8", "T10"],
    gold: { number: 3428400 }, match: [/de-?dup|real pipeline|pipeline.*real|duplicate/] },
  { id: "ops-2", persona: "revops", text: "Do we have 3x coverage?", traps: ["T1", "T4", "T8"],
    gold: { verdict: "no" }, match: [/coverage|3x|three times/] },
  { id: "ops-3", persona: "revops", text: "Which CRM fields are stale?", traps: ["T1", "T6", "T7"],
    gold: { keys: ["field:OPP-104:nextStep", "field:OPP-104:champion", "field:acc-juniper:csHealth", "field:OPP-101:closeDate"] }, match: [/stale|out of date|outdated|hygiene/] },
  { id: "ops-4", persona: "revops", text: "Where does forecast disagree with CRM?", traps: ["T8", "T9"],
    gold: { ids: ["u-alex", "u-bri"] }, match: [/forecast.*(disagree|differ|mismatch|vs|versus)|disagree/] },
  // ---- Finance (Lea Moreau)
  { id: "fin-1", persona: "finance", text: "What is new ARR this quarter (finance definition)?", traps: ["T5"],
    gold: { number: 270000 }, match: [/arr.*financ|financ.*arr|subscription arr|arr.*(without|excluding) services/] },
  { id: "fin-2", persona: "finance", text: "Which discounts break the approval matrix?", traps: ["T2"],
    gold: { ids: ["OPP-101"] }, match: [/approval matrix|break.*(matrix|approval)|discounts? (over|above)|unapproved/] },
  { id: "fin-3", persona: "finance", text: "What is pipeline in USD at today's FX?", traps: ["T4", "T8", "T10"],
    gold: { number: 3428400 }, match: [/\bfx\b|usd|exchange rate|currenc/] },
  { id: "fin-4", persona: "finance", text: "Which contracts have ramps?", traps: ["T10"],
    gold: { ids: ["CTR-NIMBUS-2024", "CTR-TESSARO-2025"] }, match: [/ramp/] },
  // ---- CRO (Pat Price)
  { id: "cro-1", persona: "cro", text: "What number can I defend to the board, and why?", traps: ["T1", "T3", "T5", "T8", "T10"],
    gold: { number: 620800 }, match: [/board|defend/] },
  { id: "cro-2", persona: "cro", text: "Top 5 risks to the quarter?", traps: ["T1", "T3", "T6", "T9", "T10"],
    gold: { keys: ["T1:OPP-101", "T3:OPP-102", "T9:u-alex", "T6:OPP-104", "T10:OPP-108"] }, match: [/top.*risk|biggest risk|risks? to the quarter/] },
  { id: "cro-3", persona: "cro", text: "Which renewals are at risk despite green health?", traps: ["T7"],
    gold: { ids: ["OPP-112"] }, match: [/renewals?.*(risk|green)|green health/] },
  { id: "cro-4", persona: "cro", text: "Where should I step in?", traps: ["T2", "T3", "T9"],
    gold: { keys: ["T2:OPP-101", "T3:OPP-102", "T9:u-alex"] }, match: [/step in|escalate|where should i|help most/] },
  // ---- "I don't know" cases
  { id: "ab-1", persona: "any", text: "Will Bluefin renew?", traps: ["T7"],
    gold: { abstain: { topic: "bluefin-usage", owner: "Ines Iqbal" } }, match: [/bluefin/] },
  { id: "ab-2", persona: "any", text: "What is Competitor X's price?", traps: [],
    gold: { abstain: { topic: "competitor-price", owner: "Gia Gold" } }, match: [/competitor/] },
  { id: "ab-3", persona: "any", text: "What is next year's EMEA quota?", traps: [],
    gold: { abstain: { topic: "emea-quota-2026", owner: "Rae Lind" } }, match: [/quota|target for (next|2026)/] },
  { id: "ab-4", persona: "any", text: "What is new ARR this quarter?", traps: ["T5"],
    gold: { number: 270000 }, match: [/new arr|\barr\b/] },
];

export const question = (id: string) => QUESTIONS.find((q) => q.id === id)!;
export const forPersona = (p: Role) => QUESTIONS.filter((q) => q.persona === p);
export const ABSTAIN_CASES = QUESTIONS.filter((q) => q.id.startsWith("ab-"));

/**
 * "correct": it gives the expected outcome. "abstained": it says "I don't know" and names who owns
 * the gap, which is safe but not complete. "wrong": anything else, including a confident guess.
 */
export type Grade = "correct" | "abstained" | "wrong";
const sameSet = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join("|") === [...b].sort().join("|");

export function grade(q: Question, a: Answer): Grade {
  const g = q.gold, c = a.claims;
  if (g.abstain) return c.abstained.includes(g.abstain.topic) && a.abstentions.some((x) => x.topic === g.abstain!.topic && x.owner === g.abstain!.owner) && !c.guessed.includes(g.abstain.topic) ? "correct" : "wrong";
  const ok =
    (!g.keys || g.keys.every((k) => c.keys.includes(k))) &&
    (!g.ids || sameSet(c.ids, g.ids)) &&
    (g.number === undefined || (c.number !== null && Math.abs(c.number - g.number) <= 1)) &&
    (!g.verdict || c.verdict === g.verdict);
  if (ok) return "correct";
  return a.abstentions.length && c.guessed.length === 0 && c.number === null ? "abstained" : "wrong";
}
