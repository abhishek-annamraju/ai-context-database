"use client";
/** The metrics panel: every number is computed from the answers and the data (lib/demos/revenue/metrics.ts). */
import type { Metrics } from "@/lib/demos/revenue/metrics";
import { money, pctText } from "./parts";

export function MetricsPanel({ m }: { m: Metrics }) {
  const tiles: [string, string, string][] = [
    ["Traps caught", `${m.traps.caught}/${m.traps.total}`, "by the detectors in Step 5"],
    ["Forecast vs CRM", `${money(m.forecast.delta)} (${pctText(m.forecast.pct)})`, `CRM Commit ${m.forecast.crm.toLocaleString("en-US")}, reconciled ${money(m.forecast.reconciled)}`],
    ["Money at risk", money(m.atRisk), "forecast deals whose evidence says otherwise"],
    ["Citation coverage", pctText(m.citations.pct), `${m.citations.cited} of ${m.citations.lines} lines cite a passage`],
    ["Correct abstentions", `${m.abstentions.correct}/${m.abstentions.total}`, m.abstentions.answeredAfterRule ? `${m.abstentions.answeredAfterRule} more answered by an approved rule` : "said “I don't know” and named the owner"],
    ["Tokens per question", `${m.tokens.grounded.toLocaleString("en-US")}`, `against ${m.tokens.naive.toLocaleString("en-US")} to send every source`],
    ["Oldest source", `${m.oldest.days} days`, m.oldest.source],
    ["Time saved", `about ${m.illustrative.hours} hours`, `Illustrative: ${m.traps.caught} issues at ${m.illustrative.minutesPerIssue} minutes each by hand`],
  ];
  return (
    <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4" data-testid="metrics-panel">
      {tiles.map(([l, v, h]) => (
        <li key={l} className="min-w-0 rounded-2xl border border-paper-line bg-white px-3 py-2 shadow-card">
          <div className="text-[11px] uppercase tracking-wide text-ink-faint">{l}</div>
          <div className="break-words font-serif text-lg font-semibold text-ink sm:text-xl">{v}</div>
          <div className="text-xs text-ink-soft">{h}</div>
        </li>
      ))}
    </ul>
  );
}
