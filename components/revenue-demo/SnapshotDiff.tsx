"use client";
/**
 * What changed since last week's forecast call: each call against the week before, CRM edits and
 * new evidence. `compact` shows only the changes that do not hold up, for a small panel.
 */
import type { Book } from "@/lib/demos/revenue/book";
import type { RevenueKB } from "@/lib/demos/revenue/kb";
import { day } from "@/lib/demos/revenue/rules";
import { FIELD_LABEL, weekDiff } from "@/lib/demos/revenue/snapshot";
import { Cites, Panel, cx, money } from "./parts";

export function SnapshotDiff({ kb, book, compact = false }: { kb: RevenueKB; book: Book; compact?: boolean }) {
  const w = weekDiff(kb, book), name = (id: string) => kb.data.users.find((u) => u.id === id)!.name;
  const rows = compact ? w.submissions.filter((s) => s.unexplained || s.explainedBy.length || (s.role === "rep" && s.changes.some((c) => c.field === "commit"))) : w.submissions;
  return (
    <div className="space-y-3">
      <Panel title={compact ? `Since last week (${day(w.from)})` : `Forecast calls: week of ${day(w.from)} against ${day(w.to)}`}>
        <ul className={cx("grid gap-1.5", !compact && "sm:grid-cols-2")} aria-label="Forecast calls">
          {rows.map((s) => (
            <li key={s.id} className={cx("rounded-xl border px-2.5 py-1.5 text-xs", s.unexplained ? "border-tint-amber-line bg-tint-amber-soft" : s.changes.length ? "border-brand/30 bg-white" : "border-paper-line bg-paper")}>
              <p className="font-semibold text-ink">{name(s.submitterId)}{s.role === "manager" ? ` for ${name(s.repId)}` : ""}</p>
              {s.changes.length ? (
                <ul className="space-y-0.5">{s.changes.filter((c) => !compact || c.field !== "bestCase").map((c) => <li key={c.field} className="text-ink">{FIELD_LABEL[c.field]}: {money(c.from)} <span aria-hidden>→</span><span className="sr-only">to</span> {money(c.to)}</li>)}</ul>
              ) : <p className="text-ink-soft">No change.</p>}
              {s.unexplained && <p className="font-semibold text-tint-amber-ink">Changed the rep&apos;s number with no reason written down.</p>}
              {s.explainedBy.length > 0 && <p className="text-ink">The rise is {s.explainedBy.map((e) => `${e.opp.id}${e.dupOf ? ` (repeats ${e.dupOf})` : ""}`).join(" and ")}.</p>}
              <Cites cites={s.cites} />
            </li>
          ))}
        </ul>
      </Panel>
      {!compact && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="CRM edits this week">
            <ul className="space-y-1.5 text-sm">{w.crm.map((e, i) => <li key={i} className="rounded-lg bg-paper px-3 py-2"><span className="font-semibold text-ink">{e.opp.name}:</span> <span className="text-ink-soft">{e.change.field === "Created" ? `entered on ${day(e.change.date)}` : `${e.change.field.toLowerCase()} from ${e.change.from} to ${e.change.to} on ${day(e.change.date)}`}</span><Cites cites={[e.cite]} /></li>)}</ul>
          </Panel>
          <Panel title="New evidence this week">
            <ul className="space-y-1.5 text-sm">{w.evidence.map((e) => <li key={e.key} className="rounded-lg bg-tint-amber-soft px-3 py-2 text-ink">{book.deals.find((d) => d.opp.id === e.oppId)!.opp.name}: the buyer&apos;s own words move the close date.<Cites cites={e.cites} /></li>)}</ul>
          </Panel>
        </div>
      )}
    </div>
  );
}
