"use client";
/**
 * Step 6's two panes: generic AI (CRM fields only) next to the Revenue Context Assistant. Answers
 * write themselves line by line as the walkthrough plays; citations appear once a line is done.
 */
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import type { Line } from "@/lib/demos/revenue/answer";
import { LineItem, cx } from "./parts";

export interface PaneProps {
  mode: "generic" | "grounded";
  lines: Line[];
  /** How many characters have been written so far (Infinity: all). */
  chars: number;
  /** Shown above the lines: a score or a grade. */
  top?: ReactNode;
  /** Replaces the lines, e.g. a Slack card. */
  body?: ReactNode;
  /** Under the header: surface tabs, and the panel they control (the body below them). */
  tabs?: ReactNode;
  panel?: { id: string; labelledBy: string };
  foot?: ReactNode;
  /** Which line the cursor points at, and whose citations are open. */
  cue?: (l: Line, k: number) => { cue?: string; citeCue?: string; open?: boolean };
  badge?: ReactNode;
  placeholder?: string;
}

export function Pane({ mode, lines, chars, top, body, tabs, panel, foot, cue, badge, placeholder }: PaneProps) {
  const g = mode === "grounded";
  const starts = useMemo(() => lines.reduce<number[]>((a, l, k) => (a.push(k ? a[k - 1] + lines[k - 1].text.length : 0), a), []), [lines]);
  const end = lines.length ? starts[lines.length - 1] + lines[lines.length - 1].text.length : 0;
  const typing = chars < end;
  const box = useRef<HTMLDivElement>(null);
  // Follow the writing, like watching someone type.
  useEffect(() => { if (typing && chars > 0 && box.current) box.current.scrollTop = box.current.scrollHeight; }, [chars, typing]);
  const shown = lines.flatMap((l, k) => (starts[k] < chars ? [{ l, k, text: chars - starts[k] >= l.text.length ? undefined : l.text.slice(0, chars - starts[k]) }] : []));
  return (
    <section aria-label={g ? "Revenue Context Assistant" : "Generic AI"} data-testid={`col-${mode}`} className={cx("flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border bg-white", g ? "border-brand/40" : "border-paper-line")}>
      <header className={cx("flex flex-wrap items-center gap-x-2 gap-y-1 border-b px-3 py-1.5", g ? "border-brand/20 bg-brand-soft/50" : "border-paper-line bg-paper")}>
        <span aria-hidden className={cx("grid h-6 w-6 place-items-center rounded-md text-xs", g ? "bg-brand text-white" : "bg-paper-line text-ink")}>{g ? "✦" : "○"}</span>
        <h3 className="text-sm font-semibold text-ink">{g ? "Revenue Context Assistant" : "Generic AI"}</h3>
        <span className="text-xs text-ink-soft">{g ? "every source, rules and definitions" : "CRM fields only"}</span>
        {badge}
      </header>
      {tabs && <div className="border-b border-paper-line px-2 py-1">{tabs}</div>}
      <div ref={box} id={panel?.id} role={panel ? "tabpanel" : undefined} aria-labelledby={panel?.labelledBy} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {top}
        {body ?? (shown.length ? (
          <ul className="space-y-1.5" aria-label={g ? "Grounded answer lines" : "Generic answer lines"}>
            {shown.map(({ l, k, text }) => <LineItem key={k} line={l} compact text={text} {...cue?.(l, k)} />)}
          </ul>
        ) : <p className="p-2 text-sm text-ink-soft">{placeholder ?? "Waiting for a request."}</p>)}
        {!typing && foot}
      </div>
    </section>
  );
}
