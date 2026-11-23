"use client";
/** Step 6: one engine, four people in three departments, four different answers, plus an AI agent over MCP. */
import { useState } from "react";
import { cx, reveal, useSceneTime } from "@/components/demo-player/clock";
import type { Model } from "@/lib/demos/hevo/model";
import { STEP_SCENES, type HSceneId } from "@/lib/demos/hevo/script";
import { AnswerCard, FILL, Head, HevoAdds, SCREEN, T } from "./Parts";

const TABS: { id: string; dept: string; who: string; scene: HSceneId; key: "rep" | "manager" | "cfo" | "de" | "mcp" }[] = [
  { id: "rep", dept: "Sales", who: "Sales Rep", scene: "a-rep", key: "rep" },
  { id: "mgr", dept: "Sales", who: "Sales Manager", scene: "a-mgr", key: "manager" },
  { id: "cfo", dept: "Leadership", who: "CFO", scene: "a-cfo", key: "cfo" },
  { id: "de", dept: "Data team", who: "Data Engineer", scene: "a-de", key: "de" },
  { id: "mcp", dept: "AI agent", who: "Agent via MCP", scene: "a-mcp", key: "mcp" },
];

export function AnswerStep({ scene, m, onPause }: { scene: HSceneId; m: Model; onPause: () => void }) {
  const at = useSceneTime(STEP_SCENES[6], scene);
  const [pick, setPick] = useState<string | null>(null);
  const view = TABS.find((t) => t.id === pick) ?? TABS.find((t) => t.scene === scene) ?? TABS[0];
  const x = pick ? Infinity : at(view.scene);
  const card = m.answers[view.key];
  return (
    <div className={SCREEN}>
      <Head n={6} sub={<>The same context graph answers each person in their own terms: evidence, a trust badge, a confidence, an action, and only what they&apos;re allowed to see.</>} />
      <div role="tablist" aria-label="Who is asking" className="flex shrink-0 gap-1 overflow-x-auto rounded-xl border border-paper-line bg-white p-1">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" data-cue={`ask-${t.id}`} aria-selected={view.id === t.id} onClick={() => { onPause(); setPick(t.id); }}
            className={cx("flex min-h-[34px] shrink-0 flex-col items-start justify-center rounded-lg px-2.5 text-left leading-tight", view.id === t.id ? "bg-brand text-white" : "text-ink hover:bg-brand-soft")}>
            <span className={cx("text-[9.5px] font-bold uppercase tracking-wider", view.id === t.id ? "text-white/80" : "text-ink-soft")}>{t.dept}</span>
            <span className="text-xs font-semibold">{t.who}</span>
          </button>
        ))}
      </div>
      <section aria-label="Answer" className={cx("rounded-2xl border border-brand/40 bg-white p-2.5 shadow-card", FILL)}>
        <AnswerCard key={view.id} c={card} x={x} />
        {view.id === "mcp" && (
          <div className="mt-2 grid gap-2 text-xs lg:grid-cols-[1.25fr_1fr]" style={reveal(x, 1600)}>
            <pre aria-label="MCP tool call" className="overflow-hidden whitespace-pre-wrap break-words rounded-lg bg-ink p-2 font-mono text-[10.5px] leading-snug text-white">{JSON.stringify(m.answers.mcpCall, null, 1)}</pre>
            <p className="rounded-lg border border-paper-line bg-paper px-2 py-1.5 text-ink">An agent asking through <T k="MCP" /> on Rohan&apos;s behalf gets <b>the same grounded answer</b>, with the same evidence, trust badge and access rules. <b>Same graph, three departments, four levels, four different answers.</b></p>
          </div>
        )}
      </section>
      <HevoAdds n={6} x={at("a-mcp")} />
    </div>
  );
}
