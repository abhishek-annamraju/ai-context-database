"use client";
/**
 * Step 4's ten extraction KPIs as a sideways carousel of compact cards: one per distinct
 * outcome, its related measures one click away. Messiness and data quality live in Step 5, not here.
 */
import { useRef, useState, type ReactNode } from "react";
import { cx } from "@/components/ui";
import type { Kpis as K } from "@/lib/extract/kpis";
import { tintAt } from "@/lib/tints";

const fmt = (n: number) => n.toLocaleString("en-US");
const pct = (x: number) => `${Math.round(x * 100)}%`;

function Card({ n, title, value, unit, meaning, tint, children }: { n: number; title: string; value: ReactNode; unit?: string; meaning: string; tint: number; children: ReactNode }) {
  const t = tintAt(tint);
  const [open, setOpen] = useState(false);
  return (
    <li className={cx("flex w-[78vw] max-w-[260px] shrink-0 snap-start flex-col rounded-2xl border border-paper-line bg-white p-3.5 shadow-card sm:w-[240px]", open && "max-w-[300px] sm:w-[300px]")}>
      <div className="flex items-center gap-2">
        <span aria-hidden className={cx("grid h-5 w-5 shrink-0 place-items-center rounded-md text-[10px] font-bold", t.tile)}>{n}</span>
        <h3 className="truncate text-sm font-semibold leading-tight text-ink" title={title}>{title}</h3>
      </div>
      <div className="mt-1.5 flex items-baseline gap-1.5"><span className={cx("font-serif text-2xl font-semibold leading-none", t.ink)}>{value}</span>{unit && <span className="truncate text-xs text-ink-soft">{unit}</span>}</div>
      <p className={cx("mt-1 text-xs text-ink-soft", !open && "line-clamp-1")}>{meaning}</p>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-2 self-start text-xs font-medium text-brand-deep hover:underline">{open ? "Hide details" : "Details"}</button>
      {open && <div className="mt-2 border-t border-paper-line pt-2 text-xs text-ink animate-stage-in">{children}</div>}
    </li>
  );
}

/** A breakdown as small labelled bars, largest first. */
function Breakdown({ data, tint, max = 5 }: { data: Record<string, number>; tint: number; max?: number }) {
  const rows = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const top = Math.max(1, ...rows.map(([, v]) => v));
  const t = tintAt(tint);
  if (!rows.length) return <p className="text-ink-soft">None yet.</p>;
  return (
    <ul className="space-y-1">
      {rows.slice(0, max).map(([k, v]) => (
        <li key={k} className="grid grid-cols-[minmax(0,1fr)_3fr_auto] items-center gap-2">
          <span className="truncate" title={k}>{k.replace(/_/g, " ")}</span>
          <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-paper-peri"><span className={cx("block h-full rounded-full", t.tile)} style={{ width: `${(v / top) * 100}%` }} /></span>
          <span className="font-semibold tabular-nums">{fmt(v)}</span>
        </li>
      ))}
      {rows.length > max && <li className="text-ink-soft">and {rows.length - max} more</li>}
    </ul>
  );
}

const Pairs = ({ items }: { items: [string, ReactNode][] }) => (
  <dl className="space-y-1">{items.map(([k, v]) => <div key={k} className="flex justify-between gap-2"><dt className="text-ink-soft">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}</dl>
);

export function ExtractionKpis({ k }: { k: K }) {
  const row = useRef<HTMLUListElement>(null);
  const scroll = (dir: number) => row.current?.scrollBy({ left: dir * Math.max(260, row.current.clientWidth * 0.8), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  return (
    <section aria-labelledby="kpi-h" className="space-y-2">
      <div className="flex items-center gap-2">
        <h2 id="kpi-h" className="mr-auto font-serif text-xl font-semibold text-ink">What extraction produced</h2>
        <button onClick={() => scroll(-1)} aria-label="Previous KPIs" className="grid h-9 w-9 place-items-center rounded-lg border border-paper-line bg-white text-ink hover:bg-brand-soft">‹</button>
        <button onClick={() => scroll(1)} aria-label="Next KPIs" className="grid h-9 w-9 place-items-center rounded-lg border border-paper-line bg-white text-ink hover:bg-brand-soft">›</button>
      </div>
      <ul ref={row} className="flex snap-x snap-mandatory items-start gap-3 overflow-x-auto scroll-smooth pb-2 [scrollbar-width:thin]" aria-label="Extraction KPIs, scroll sideways for more">
        <Card n={1} title="Documents processed" value={fmt(k.documents.processed)} meaning="Read and tagged, by kind of document." tint={1}>
          <Breakdown data={k.documents.byKind} tint={1} />
        </Card>
        <Card n={2} title="Structured data extracted" value={fmt(k.structured.tables)} unit={k.structured.tables === 1 ? "table" : "tables"} meaning="Tables found inside documents, recovered as rows and columns." tint={3}>
          <Pairs items={[["Rows recovered", fmt(k.structured.rows)], ["Columns recovered", fmt(k.structured.columns)], ["Catalogue records", fmt(k.structured.records)]]} />
          {k.structured.byDoc.length > 0 && <p className="mt-1 text-ink-soft">From {k.structured.byDoc.map((d) => d.doc).join(", ")}</p>}
        </Card>
        <Card n={3} title="Knowledge fragments" value={fmt(k.fragments.total)} meaning="Small typed pieces of meaning, each traceable to its source." tint={0}>
          <Breakdown data={k.fragments.byType} tint={0} />
        </Card>
        <Card n={4} title="Entities identified" value={fmt(k.entities.unique)} unit="unique IDs" meaning="Record IDs found in the text, matched by the context database's ID patterns." tint={3}>
          {k.entities.byType.length ? (
            <ul className="space-y-1">{k.entities.byType.slice(0, 4).map((e) => <li key={e.type} className="flex justify-between gap-2"><span className="truncate" title={e.examples.join(", ")}>{e.type} <span className="text-ink-soft">({e.examples.slice(0, 2).join(", ")})</span></span><span className="font-semibold tabular-nums">{fmt(e.count)}</span></li>)}</ul>
          ) : <p className="text-ink-soft">No record IDs in the extracted text.</p>}
        </Card>
        <Card n={5} title="Relationships established" value={fmt(k.relationships.total)} meaning="Links between fragments, to the context database and to documents." tint={2}>
          <Breakdown data={{ ...k.relationships.byKind, "filed under database": k.relationships.filed, "from document": k.relationships.toDocuments }} tint={2} max={4} />
        </Card>
        <Card n={6} title="Source traceability" value={pct(k.traceability.total ? k.traceability.withSource / k.traceability.total : 0)} unit="linked to a source" meaning="Every answer can cite where its context came from." tint={1}>
          <Pairs items={[["Linked to a document", `${fmt(k.traceability.withSource)} of ${fmt(k.traceability.total)}`], ["With the exact passage", `${fmt(k.traceability.withPassage)} of ${fmt(k.traceability.total)}`]]} />
        </Card>
        <Card n={7} title="Extraction validation" value={pct(k.validation.rate)} unit="accepted" meaning="Fragments accepted, still pending review, or rejected." tint={3}>
          <Pairs items={[["Accepted", fmt(k.validation.active)], ["Pending review", fmt(k.validation.pending)], ["Rejected", fmt(k.validation.rejected)]]} />
        </Card>
        <Card n={8} title="Rules & metrics discovered" value={fmt(k.rulesMetrics.rules + k.rulesMetrics.exceptions + k.rulesMetrics.learned + k.rulesMetrics.metrics)} meaning="Business rules, exceptions and metric definitions found." tint={4}>
          <Pairs items={[["Rules", fmt(k.rulesMetrics.rules)], ["Exceptions", fmt(k.rulesMetrics.exceptions)], ["Learned rules", fmt(k.rulesMetrics.learned)], ["Metric definitions", fmt(k.rulesMetrics.metrics)], ["Formulas", fmt(k.rulesMetrics.formulas)]]} />
        </Card>
        <Card n={9} title="Lean text efficiency" value={pct(k.lean.pct)} unit="fewer tokens" meaning="Shorter same-meaning text sent to the AI." tint={5}>
          <Pairs items={[["Original → lean tokens", `${fmt(k.lean.original)} → ${fmt(k.lean.lean)}`], ["Tokens saved", fmt(k.lean.saved)], ["Lean versions accepted", `${fmt(k.lean.accepted)} of ${fmt(k.lean.of)}`]]} />
        </Card>
        <Card n={10} title="Business question coverage" value={`${k.questions.supported.length} of ${k.questions.total}`} unit="questions" meaning="Your Step 1 questions that extracted knowledge now supports." tint={0}>
          {!k.questions.total ? <p className="text-ink-soft">No questions chosen in Step 1.</p> : k.questions.lacking.length ? (
            <details>
              <summary className="cursor-pointer font-medium text-brand-deep">{k.questions.lacking.length} lacking context</summary>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">{k.questions.lacking.map((q) => <li key={q}>{q}</li>)}</ul>
            </details>
          ) : <p className="text-tint-teal-ink">Every question has supporting knowledge.</p>}
        </Card>
      </ul>
    </section>
  );
}
