/**
 * Step 7: a thumbs-down and a short hint become a proposed rule, and the rule's owner approves it.
 * Only an approved rule changes answers. Hints are read with plain rules (no AI needed); a hint the
 * rules can't place is kept as a note for the owner instead of guessing.
 */
import { cite, pid, type Cite, type RevenueKB } from "./kb";
import { ARR_LABEL, type ArrDef, type LearnedRule } from "./glossary";

export interface Proposal { key: "arr"; value: ArrDef; text: string; owner: string; team: string; cites: Cite[] }

export const HINTS = [
  "ARR = finance definition",
  "ARR excludes services and one-time fees",
  "Use the sales slide ARR, with services",
];

const FINANCE = /financ|subscription|exclud\w* (services|one-time)|without services|no services|board/i;
const SALES = /sales|slide|includ\w* services|with services|bookings/i;

/** What a hint asks for, if the rules can tell. */
export function proposeFromHint(kb: RevenueKB, hint: string): Proposal | null {
  const t = hint.trim();
  if (!/\barr\b|recurring/i.test(t)) return null;
  const value: ArrDef | null = FINANCE.test(t) && !/sales slide/i.test(t) ? "finance" : SALES.test(t) ? "sales" : null;
  if (!value) return null;
  const owner = kb.data.owners.find((o) => o.id === "OWN-arr")!;
  return {
    key: "arr", value, owner: owner.owner, team: owner.team,
    text: `ARR means the ${ARR_LABEL[value].toLowerCase()}.`,
    cites: [cite(kb, pid("glossary", `arr:arr-${value}`)), cite(kb, pid("playbook_rules", owner.id)), ...(value === "finance" ? [cite(kb, pid("email_threads", "EM-09-1"))] : [cite(kb, pid("slack_messages", "SL-16"))])],
  };
}

/** The owner approves: the proposal becomes a rule every later answer uses. */
export function approve(p: Proposal, from: string, date: string, n: number): LearnedRule {
  return { id: `R${n}`, key: p.key, value: p.value, text: p.text, approvedBy: `${p.owner} (${p.team})`, date, from };
}
