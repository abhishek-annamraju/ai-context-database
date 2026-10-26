"use client";
/** The metrics panel: every number is computed from the answers and the data (lib/demos/revenue/metrics.ts). */
import type { Metrics } from "@/lib/demos/revenue/metrics";
import { SKILLS } from "@/lib/demos/revenue/skills";
import { Panel, cx, money, pctText } from "./parts";

export function AccuracyBars({ m }: { m: Metrics }) {
  const rows = [m.stages.schema, m.stages.context, m.stages.learning];
  return (
    <ol className="space-y-2" aria-label="Accuracy by stage">
      {rows.map((s, i) => (
        <li key={i} className="text-sm" data-testid={`accuracy-${i}`}>
          <div className="flex flex-wrap justify-between gap-2 text-ink">
            <span className="font-semibold">{s?.label ?? "After learning"}</span>
            <span>{s ? `${pctText(s.accuracy)} (${s.correct} of ${s.total} right${s.abstained ? `, ${s.abstained} safe “I don't know”` : ""}${s.wrong ? `, ${s.wrong} wrong` : ""})` : "Teach a rule in Step 7 to see this"}</span>
          </div>
          <div className="mt-1 h-3 overflow-hidden rounded-full bg-paper-line" aria-hidden>
            <div className={cx("h-full rounded-full transition-[width] duration-700", i === 0 ? "bg-bad" : i === 1 ? "bg-brand" : "bg-ok")} style={{ width: s ? `${Math.max(2, s.accuracy * 100)}%` : "0%" }} />
          </div>
        </li>
      ))}
    </ol>
  );
}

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
    <div className="space-y-4" data-testid="metrics-panel">
      <Panel title="Accuracy on the 24-question set"><AccuracyBars m={m} /></Panel>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map(([l, v, h]) => (
          <li key={l} className="min-w-0 rounded-2xl border border-paper-line bg-white px-3 py-2 shadow-card">
            <div className="text-[11px] uppercase tracking-wide text-ink-faint">{l}</div>
            <div className="break-words font-serif text-xl font-semibold text-ink">{v}</div>
            <div className="text-xs text-ink-soft">{h}</div>
          </li>
        ))}
      </ul>
      <Panel title="Step 6 checks, computed">
        <ul className="grid gap-2 sm:grid-cols-2">
          {m.skills.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-paper px-3 py-2 text-sm">
              <span className="font-semibold text-ink">{SKILLS.find((k) => k.id === s.id)!.name}</span>
              <span className="text-ink-soft">Generic <b className="text-bad">{s.generic}/10</b> · Grounded <b className="text-tint-teal-ink">{s.grounded}/10</b></span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
