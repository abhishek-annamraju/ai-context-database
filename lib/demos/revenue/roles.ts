/**
 * Who is asking. Each persona is a Keyline Identity person with a role, and the role decides what
 * an answer shows: a rep sees only their own deals, discount numbers are shown to Finance and the
 * deal owner, and a rep who asks about someone else's deal gets a polite refusal.
 */
import { ACCOUNT_WORDS, cite, pid, type RevenueKB } from "./kb";
import type { Abstention, Answer, Line } from "./answer";
import { finish, L } from "./answer";

export type Role = "rep" | "manager" | "revops" | "finance" | "cro";
export interface Viewer { role: Role; userId: string; name: string; label: string; blurb: string; emoji: string }

export const VIEWERS: Record<Role, Viewer> = {
  rep: { role: "rep", userId: "u-alex", name: "Alex Abara", label: "Rep", blurb: "Account Executive, NA East. Owns Orbitline and Alder & Pike.", emoji: "🧑‍💼" },
  manager: { role: "manager", userId: "u-mo", name: "Mo Marsh", label: "Manager", blurb: "Sales Manager, North America. Runs Thursday's forecast call.", emoji: "🧭" },
  revops: { role: "revops", userId: "u-rae", name: "Rae Lind", label: "RevOps", blurb: "RevOps Lead. Owns CRM hygiene and the forecast process.", emoji: "🛠️" },
  finance: { role: "finance", userId: "u-lea", name: "Lea Moreau", label: "Finance", blurb: "Director, Corporate Finance. Owns the ARR definition.", emoji: "📒" },
  cro: { role: "cro", userId: "u-pat", name: "Pat Price", label: "CRO", blurb: "Chief Revenue Officer. Presents to the board on Monday.", emoji: "🎯" },
};
export const ROLES = Object.keys(VIEWERS) as Role[];

/** A rep sees their own deals; everyone else sees the whole book. */
export const canSee = (v: Viewer, ownerId: string) => v.role !== "rep" || ownerId === v.userId;
/** Discount numbers: Finance, and the rep who owns the deal. */
export const seesDiscount = (v: Viewer, ownerIds: string[]) => v.role === "finance" || (ownerIds.length > 0 && ownerIds.every((id) => id === v.userId));

export interface View { lines: Line[]; abstentions: Abstention[]; hidden: number; redacted: number }

/** The answer as this viewer may see it. Lines about other reps' deals are left out and counted. */
export function viewFor(kb: RevenueKB, a: Answer, v: Viewer): View {
  const owner = (opp: string) => kb.data.opportunities.find((o) => o.id === opp)?.ownerId;
  let hidden = 0, redacted = 0;
  // A rep sees a line only if every deal and person in it is their own.
  const foreign = (owners: string[]) => v.role === "rep" && owners.some((id) => id !== v.userId);
  const lines = a.lines.flatMap((l) => {
    const owners = [...(l.opps ?? []).map(owner).filter((x): x is string => !!x), ...(l.reps ?? [])];
    if (foreign(owners)) return (hidden++, []);
    if (l.discount && !seesDiscount(v, owners)) return (redacted++, [{ ...l, text: l.discount.redacted }]);
    return [l];
  });
  if (hidden && a.lines[0]?.kind === "lead" && lines[0] !== a.lines[0]) {
    lines.unshift(L("lead", `${a.title}, for your deals only. ${hidden} line${hidden === 1 ? " is" : "s are"} about other reps' deals and stay hidden.`, [cite(kb, pid("crm_accounts", v.userId))], { reps: [v.userId] }));
  }
  // An "I don't know" about another rep's deal goes with that deal.
  const abstentions = a.abstentions.filter((x) => !foreign(x.cites.flatMap((c) => kb.byId.get(c.passage)?.opps ?? []).map(owner).filter((id): id is string => !!id)));
  return { lines, abstentions, hidden, redacted };
}

/** A rep asking about an account they do not own: a polite no, with who to ask. */
export function refusal(kb: RevenueKB, v: Viewer, question: string, id: string): Answer | null {
  if (v.role !== "rep") return null;
  const t = question.toLowerCase();
  const acc = Object.entries(ACCOUNT_WORDS).find(([, ws]) => ws.some((w) => new RegExp(`\\b${w.replace(/[&]/g, "\\$&")}\\b`).test(t)))?.[0];
  if (!acc) return null;
  const a = kb.data.accounts.find((x) => x.id === acc)!;
  const mine = kb.data.opportunities.some((o) => o.accountId === acc && o.ownerId === v.userId);
  if (mine || a.ownerId === v.userId) return null;
  const owner = kb.data.users.find((u) => u.id === a.ownerId)!, mgr = kb.data.users.find((u) => u.id === owner.managerId);
  const lines = [
    L("refusal", `Sorry, I can't share deals for ${a.name} with you. They belong to ${owner.name}.`, [cite(kb, pid("crm_accounts", a.id), `Owner ${owner.name}.`)]),
    L("note", `You can ask ${owner.name}${mgr ? ` or ${mgr.name}` : ""}. I can help with your own accounts.`, [cite(kb, pid("crm_accounts", owner.id))]),
  ];
  return { ...finish(kb, { id, title: question, mode: "grounded", lines, abstentions: [], claims: { verdict: "refused" } }), refused: true };
}
