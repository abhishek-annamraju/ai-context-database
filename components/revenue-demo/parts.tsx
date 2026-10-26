"use client";
/** Small shared pieces for /revenue-gtm-demo: citations, answer lines, chips and section cards. */
import type { ReactNode } from "react";
import type { Abstention, Line, LineKind } from "@/lib/demos/revenue/answer";
import type { Cite } from "@/lib/demos/revenue/kb";
import { SOURCES } from "@/lib/demos/revenue/data";
import { day } from "@/lib/demos/revenue/rules";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export const sourceName = (id: string) => SOURCES.find((s) => s.id === id)?.title ?? id;
export const sourceIcon = (id: string) => SOURCES.find((s) => s.id === id)?.icon ?? "📄";

const KIND: Record<LineKind, { icon: string; label: string; cls: string }> = {
  lead: { icon: "★", label: "Summary", cls: "border-brand/30 bg-brand-soft" },
  fact: { icon: "•", label: "Fact", cls: "border-paper-line bg-white" },
  risk: { icon: "!", label: "Risk", cls: "border-tint-amber-line bg-tint-amber-soft" },
  action: { icon: "→", label: "Action", cls: "border-tint-teal-line bg-tint-teal-soft" },
  abstain: { icon: "?", label: "I don't know", cls: "border-tint-violet-line bg-tint-violet-soft" },
  note: { icon: "i", label: "Note", cls: "border-paper-line bg-paper" },
  refusal: { icon: "✋", label: "Not shared", cls: "border-tint-rose-line bg-tint-rose-soft" },
};

/**
 * The citations behind a line: source, record, date and the exact words. A disclosure that opens on
 * click; `open` forces it open (the walkthrough opening one), `bare` drops the disclosure.
 */
export function Cites({ cites, label = "Sources", open, bare, cue }: { cites: Cite[]; label?: string; open?: boolean; bare?: boolean; cue?: string }) {
  if (!cites.length) return null;
  const list = (
    <ul className="mt-1 space-y-1">
      {cites.map((c, i) => (
        <li key={`${c.passage}-${i}`} className="rounded-lg border border-paper-line bg-white px-2 py-1.5 text-xs">
          <span className="font-semibold text-ink"><span aria-hidden>{sourceIcon(c.source)}</span> {sourceName(c.source)}</span>
          <span className="text-ink-soft"> · <code className="break-all">{c.ref}</code> · {day(c.date)}</span>
          <q className="mt-0.5 block break-words text-ink-soft">{c.quote}</q>
        </li>
      ))}
    </ul>
  );
  if (bare) return list;
  return (
    <details className="group mt-1" open={open || undefined}>
      <summary data-cue={cue} className="inline-flex min-h-[28px] cursor-pointer list-none items-center gap-1 rounded-md px-1 text-xs font-semibold text-brand-deep hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="transition-transform group-open:rotate-90">▸</span> {label} ({cites.length})
      </summary>
      {list}
    </details>
  );
}

/**
 * One answer line with its kind, chips and citations. `text` shows part of the line while it is
 * being written; citations appear once it is complete. `cue` and `citeCue` mark it for the cursor.
 */
export function LineItem({ line, compact = false, text, open, cue, citeCue }: { line: Line; compact?: boolean; text?: string; open?: boolean; cue?: string; citeCue?: string }) {
  const k = KIND[line.kind];
  const done = text === undefined || text.length >= line.text.length;
  return (
    <li data-cue={cue} className={cx("rounded-xl border px-3 py-2", k.cls)}>
      <div className="flex gap-2">
        <span aria-hidden className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white text-[11px] font-bold text-ink shadow-card">{k.icon}</span>
        <div className="min-w-0 flex-1">
          <p className={cx("break-words text-ink", compact ? "text-sm" : "text-[15px] leading-snug", line.kind === "lead" && "font-semibold")}><span className="sr-only">{k.label}: </span>{text ?? line.text}</p>
          {done && !!line.chips?.length && <p className="mt-1 flex flex-wrap gap-1">{line.chips.map((c) => <Chip key={c}>{c}</Chip>)}</p>}
          {done && <Cites cites={line.cites} open={open} cue={citeCue} />}
        </div>
      </div>
    </li>
  );
}

export function Lines({ lines, compact, label }: { lines: Line[]; compact?: boolean; label: string }) {
  return <ul className="space-y-2" aria-label={label}>{lines.map((l, i) => <LineItem key={i} line={l} compact={compact} />)}</ul>;
}

export function Chip({ children, tone = "amber" }: { children: ReactNode; tone?: "amber" | "violet" | "teal" | "rose" | "indigo" | "cyan" }) {
  const t = { amber: "bg-tint-amber-soft text-tint-amber-ink", violet: "bg-tint-violet-soft text-tint-violet-ink", teal: "bg-tint-teal-soft text-tint-teal-ink", rose: "bg-tint-rose-soft text-tint-rose-ink", indigo: "bg-tint-indigo-soft text-tint-indigo-ink", cyan: "bg-tint-cyan-soft text-tint-cyan-ink" }[tone];
  return <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold", t)}>{children}</span>;
}

export function Trust({ grade }: { grade: "A" | "B" | "C" }) {
  const t = { A: "bg-ok-soft text-tint-teal-ink", B: "bg-brand-soft text-brand-deep", C: "bg-warn-soft text-warn" }[grade];
  const what = { A: "system of record", B: "CRM or conversation", C: "chat or unapproved" }[grade];
  return <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold", t)} title={`Trust ${grade}: ${what}`}>Trust {grade}<span className="sr-only">, {what}</span></span>;
}

export function Panel({ title, children, action, className, tone }: { title?: ReactNode; children: ReactNode; action?: ReactNode; className?: string; tone?: "brand" | "plain" }) {
  return (
    <section className={cx("min-w-0 rounded-2xl border p-4 shadow-card sm:p-5", tone === "brand" ? "border-brand/25 bg-brand-soft/40" : "border-paper-line bg-white", className)}>
      {(title || action) && <header className="mb-3 flex flex-wrap items-start justify-between gap-2">{title && <h3 className="font-serif text-lg font-semibold text-ink">{title}</h3>}{action}</header>}
      {children}
    </section>
  );
}

export function GapNote({ x, compact = false }: { x: Abstention; compact?: boolean }) {
  return (
    <div className={cx("rounded-xl border border-tint-violet-line bg-tint-violet-soft text-tint-violet-ink", compact ? "px-2 py-1.5 text-xs" : "px-3 py-2 text-sm")}>
      <p><span className="font-semibold">Missing:</span> {x.missing}</p>
      <p><span className="font-semibold">Owner:</span> {x.owner} ({x.team})</p>
      {!compact && <Cites cites={x.cites} label="Evidence" />}
    </div>
  );
}

export const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
export const pctText = (x: number) => `${Math.round(x * 100)}%`;
