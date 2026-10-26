/**
 * What changed since last week: each rep's and manager's forecast call against the week before,
 * the CRM edits in between, and the new evidence in calls, emails and Slack. Where a change can be
 * explained by the records (new deals that add up to a pipeline jump), the explanation is shown.
 */
import { cite, pid, type Cite, type RevenueKB } from "./kb";
import type { Book } from "./book";
import { addDays } from "./rules";
import type { FieldChange, Opportunity, Submission } from "./types";

export type Field = "commit" | "bestCase" | "pipeline";
export const FIELD_LABEL: Record<Field, string> = { commit: "Commit", bestCase: "Best case", pipeline: "Pipeline" };

export interface SubDiff {
  id: string; repId: string; submitterId: string; role: "rep" | "manager";
  last: Submission; now: Submission;
  changes: { field: Field; from: number; to: number }[];
  /** A manager changed a rep's number without writing why (PB-11). */
  unexplained: boolean;
  /** New deals entered this week that account for a pipeline change, and whether they repeat a deal. */
  explainedBy: { opp: Opportunity; dupOf: string | null }[];
  cites: Cite[];
}
export interface CrmEdit { opp: Opportunity; change: FieldChange; cite: Cite }
export interface WeekDiff { from: string; to: string; submissions: SubDiff[]; crm: CrmEdit[]; evidence: { key: string; oppId: string; cites: Cite[] }[] }

export function weekDiff(kb: RevenueKB, book: Book): WeekDiff {
  const d = kb.data;
  const weeks = [...new Set(d.submissions.map((s) => s.week))].sort();
  const [from, to] = weeks.slice(-2);
  const submissions: SubDiff[] = d.submissions.filter((s) => s.week === to).map((now) => {
    const last = d.submissions.find((s) => s.week === from && s.submitterId === now.submitterId && s.forRepId === now.forRepId)!;
    const changes = (["commit", "bestCase", "pipeline"] as Field[]).filter((f) => last[f] !== now[f]).map((f) => ({ field: f, from: last[f], to: now[f] }));
    const rep = d.submissions.find((s) => s.week === to && s.role === "rep" && s.forRepId === now.forRepId);
    const unexplained = now.role === "manager" && !!rep && now.commit !== rep.commit && !now.note.trim();
    // New deals for this rep this week that add up to the pipeline change.
    const added = d.opportunities.filter((o) => o.ownerId === now.forRepId && o.createdDate > from && o.createdDate <= to);
    const pipe = changes.find((c) => c.field === "pipeline");
    const explainedBy = pipe && added.length && added.reduce((n, o) => n + o.amount, 0) === pipe.to - pipe.from
      ? added.map((o) => ({ opp: o, dupOf: book.deals.find((x) => x.opp.id === o.id)?.dupOf ?? null })) : [];
    return {
      id: now.id, repId: now.forRepId, submitterId: now.submitterId, role: now.role, last, now, changes, unexplained, explainedBy,
      cites: [cite(kb, pid("forecast_submissions", last.id)), cite(kb, pid("forecast_submissions", now.id))],
    };
  });
  const crm = d.opportunities.flatMap((o) => o.history.map((h, i) => ({ h, i })).filter(({ h }) => h.date > from && h.date <= to)
    .map(({ h, i }) => ({ opp: o, change: h, cite: cite(kb, pid("crm_opportunities", `${o.id}#change-${i + 1}`)) })));
  // New evidence this week: risks whose conversation passages are dated inside the window.
  const since = addDays(to, -7);
  const evidence = book.deals.flatMap((x) => x.risks.filter((r) => r.trap === "T1").map((r) => ({
    key: r.key, oppId: x.opp.id, cites: r.cites.filter((c) => c.date > since && c.source !== "crm_opportunities"),
  }))).filter((e) => e.cites.length);
  return { from, to, submissions, crm, evidence };
}
