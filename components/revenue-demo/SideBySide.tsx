"use client";
/** Generic AI (CRM fields only) next to the context-grounded answer, each with its score or grade. */
import type { ReactNode } from "react";
import type { Answer } from "@/lib/demos/revenue/answer";
import type { View } from "@/lib/demos/revenue/roles";
import { Lines, cx } from "./parts";

export function Column({ mode, answer, view, top, bottom }: { mode: "generic" | "grounded"; answer: Answer; view?: View; top?: ReactNode; bottom?: ReactNode }) {
  const g = mode === "grounded";
  const lines = view?.lines ?? answer.lines;
  return (
    <section aria-label={g ? "Context-grounded answer" : "Generic AI answer"} className={cx("min-w-0 rounded-2xl border p-3 shadow-card sm:p-4", g ? "border-brand/30 bg-white" : "border-paper-line bg-paper")} data-testid={`col-${mode}`}>
      <header className="mb-2 flex flex-wrap items-center gap-2">
        <span aria-hidden className={cx("grid h-7 w-7 place-items-center rounded-lg text-sm", g ? "bg-brand text-white" : "bg-paper-line text-ink-soft")}>{g ? "✦" : "○"}</span>
        <h3 className="font-semibold text-ink">{g ? "Revenue Context Assistant" : "Generic AI"}</h3>
        <span className="text-xs text-ink-soft">{g ? "every source, rules and definitions" : "CRM fields only"}</span>
        {answer.engine === "live" && <span className="rounded-full bg-tint-cyan-soft px-2 py-0.5 text-[11px] font-semibold text-tint-cyan-ink">Live AI wording</span>}
      </header>
      {top}
      {answer.routedTo && <p className="mb-2 text-xs text-ink-soft">Closest question with rules: “{answer.routedTo}”</p>}
      <Lines lines={lines} compact label={g ? "Grounded answer lines" : "Generic answer lines"} />
      {view && (view.hidden > 0 || view.redacted > 0) && (
        <p className="mt-2 rounded-lg bg-paper-peri px-2.5 py-1.5 text-xs text-ink">
          {view.hidden > 0 && `${view.hidden} line${view.hidden === 1 ? "" : "s"} about other reps' deals hidden for this role. `}
          {view.redacted > 0 && `${view.redacted} discount detail${view.redacted === 1 ? "" : "s"} shown to Finance and the deal owner only.`}
        </p>
      )}
      <p className="mt-2 text-xs text-ink-faint">Tokens sent: {answer.tokens.sent.toLocaleString("en-US")} (sending every source: {answer.tokens.everything.toLocaleString("en-US")})</p>
      {bottom}
    </section>
  );
}

export function SideBySide({ generic, grounded }: { generic: ReactNode; grounded: ReactNode }) {
  return <div className="grid gap-3 lg:grid-cols-2">{generic}{grounded}</div>;
}
