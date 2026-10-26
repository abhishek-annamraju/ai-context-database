"use client";
/** Step 8: what the assistant knows, the metrics, where it can answer, and an export. Everything stays in the browser. */
import { useMemo } from "react";
import { SOURCES } from "@/lib/demos/revenue/data";
import type { LearnedRule } from "@/lib/demos/revenue/glossary";
import type { RevenueKB } from "@/lib/demos/revenue/kb";
import type { Metrics } from "@/lib/demos/revenue/metrics";
import { makeCtx } from "@/lib/demos/revenue/offlineCompiler";
import { VIEWERS, viewFor, type Role } from "@/lib/demos/revenue/roles";
import { day } from "@/lib/demos/revenue/rules";
import { runSkill } from "@/lib/demos/revenue/skills";
import { readiness, type Resolution } from "@/lib/demos/revenue/steps";
import { SURFACES, toSurface } from "@/lib/demos/revenue/surfaces";
import type { TrapId } from "@/lib/demos/revenue/traps";
import { MetricsPanel } from "./MetricsPanel";
import { Panel, sourceName } from "./parts";

function download(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function StepLaunch({ kb, persona, rules, resolved, metrics }: { kb: RevenueKB; persona: Role; rules: LearnedRule[]; resolved: Partial<Record<TrapId, Resolution>>; metrics: Metrics | null }) {
  const x = useMemo(() => makeCtx(kb, rules, VIEWERS[persona]), [kb, rules, persona]);
  const brief = useMemo(() => runSkill(x, "forecast-prep", "grounded"), [x]);
  const view = viewFor(x.kb, brief, VIEWERS[persona]);
  const ready = readiness(x.kb, x.book, resolved, rules, SOURCES);
  const checks = SURFACES.map((s) => {
    const sf = toSurface(brief, view, s.id, SOURCES);
    return { ...s, cited: sf.items.every((i) => i.cites.length > 0), gaps: view.abstentions.every((g) => sf.abstentions.some((k) => k.topic === g.topic)), n: sf.items.length };
  });
  const markdown = () => [
    `# ${brief.title}: Keyline Identity, ${day(kb.data.asOf)}`, "", `Viewed as ${VIEWERS[persona].label} (${VIEWERS[persona].name}). Every line cites its source.`, "",
    ...view.lines.map((l) => `- ${l.text}\n${l.cites.map((c) => `  - ${sourceName(c.source)} ${c.ref} (${day(c.date)}): "${c.quote}"`).join("\n")}`),
    "", "## I don't know", ...view.abstentions.map((g) => `- ${g.missing} Owner: ${g.owner} (${g.team}).`),
    "", "## Approved rules", ...(rules.length ? rules.map((r) => `- ${r.text} Approved by ${r.approvedBy} on ${day(r.date)}.`) : ["- None yet."]),
  ].join("\n");
  return (
    <div className="space-y-4">
      <Panel tone="brand" title="Ready to launch?">
        <ul className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <li className="rounded-lg bg-white px-3 py-2"><span className="block text-xs text-ink-faint">Readiness</span><span className="font-serif text-2xl font-semibold text-ink">{ready.score}/100</span></li>
          <li className="rounded-lg bg-white px-3 py-2"><span className="block text-xs text-ink-faint">Traps handled</span><span className="font-serif text-2xl font-semibold text-ink">{Object.keys(resolved).length}/{Object.values(x.book.findings).filter((f) => f.found).length}</span></li>
          <li className="rounded-lg bg-white px-3 py-2"><span className="block text-xs text-ink-faint">Approved rules</span><span className="font-serif text-2xl font-semibold text-ink">{rules.length}</span></li>
          <li className="rounded-lg bg-white px-3 py-2"><span className="block text-xs text-ink-faint">Passages</span><span className="font-serif text-2xl font-semibold text-ink">{x.kb.passages.length}</span></li>
        </ul>
        {ready.score < 90 && <p className="mt-2 text-sm text-ink-soft">To raise readiness: resolve the traps in Step 5 and approve the ARR rule in Step 7.</p>}
      </Panel>
      {metrics ? <MetricsPanel m={metrics} /> : <p className="text-sm text-ink-soft">Measuring…</p>}
      <Panel title="Where it answers">
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {checks.map((c) => (
            <li key={c.id} className="rounded-lg bg-paper px-3 py-2 text-sm">
              <span className="font-semibold text-ink">{c.label}</span>
              <span className="block text-xs text-ink-soft">{c.n} items · {c.cited ? "every item cited" : "missing citations"} · {c.gaps ? "“I don't know” kept" : "an “I don't know” is missing"}</span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Export">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => download("forecast-call-prep.md", "text/markdown", markdown())} className="min-h-[44px] rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Download the brief (Markdown)</button>
          <button type="button" onClick={() => download("revenue-context.json", "application/json", JSON.stringify({ asOf: kb.data.asOf, persona, rules, resolved, metrics: metrics && { ...metrics, stages: Object.fromEntries(Object.entries(metrics.stages).map(([k, v]) => [k, v && { ...v, grades: undefined }])) } }, null, 2))} className="min-h-[44px] rounded-xl border border-brand/30 bg-white px-4 text-sm font-semibold text-ink hover:bg-brand-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Download rules and metrics (JSON)</button>
        </div>
        <p className="mt-2 text-xs text-ink-soft">Files are made in your browser. Nothing is sent anywhere.</p>
      </Panel>
    </div>
  );
}
