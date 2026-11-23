"use client";
/**
 * Step 6: proactive intelligence. Nobody asks: the context layer tells four people in three
 * departments what changed, on their channel, at their time. They can still ask a follow-up, and an AI
 * agent can subscribe or ask through MCP.
 */
import { useState } from "react";
import { cx, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import type { Model } from "@/lib/demos/hevo/model";
import { STEP_SCENES, type HSceneId } from "@/lib/demos/hevo/script";
import { AnswerCard, FILL, FollowUp, Head, HevoAdds, SCREEN, T } from "./Parts";

const TABS: { id: "rep" | "manager" | "cfo" | "de" | "mcp"; dept: string; who: string; scene: HSceneId }[] = [
  { id: "rep", dept: "Sales", who: "Sales Rep", scene: "a-rep" },
  { id: "manager", dept: "Sales", who: "Sales Manager", scene: "a-mgr" },
  { id: "cfo", dept: "Leadership", who: "CFO", scene: "a-cfo" },
  { id: "de", dept: "Data team", who: "Data Engineer", scene: "a-de" },
  { id: "mcp", dept: "AI agent", who: "Agent via MCP", scene: "a-mcp" },
];

export function ProactiveStep({ scene, m, onPause }: { scene: HSceneId; m: Model; onPause: () => void }) {
  const at = useSceneTime(STEP_SCENES[6], scene);
  const [pick, setPick] = useState<string | null>(null);
  const view = TABS.find((t) => t.id === pick) ?? TABS.find((t) => t.scene === scene) ?? TABS[0];
  const x = pick ? Infinity : at(view.scene);
  const push = m.proactive.find((p) => p.id === view.id);
  return (
    <div className={SCREEN}>
      <Head n={6} sub={<>Nobody has to ask. The context layer tells each person what changed, on their channel, at their time, with evidence, trust and only what they&apos;re allowed to see.</>} />
      <div role="tablist" aria-label="Messages sent on Monday" className="flex shrink-0 gap-1 overflow-x-auto rounded-xl border border-paper-line bg-white p-1">
        {TABS.map((t) => {
          const p = m.proactive.find((x) => x.id === t.id);
          return (
            <button key={t.id} type="button" role="tab" data-cue={`ask-${t.id === "manager" ? "mgr" : t.id}`} aria-selected={view.id === t.id} onClick={() => { onPause(); setPick(t.id); }}
              className={cx("flex min-h-[34px] shrink-0 flex-col items-start justify-center rounded-lg px-2.5 text-left leading-tight", view.id === t.id ? "bg-brand text-white" : "text-ink hover:bg-brand-soft")}>
              <span className={cx("text-[9.5px] font-bold uppercase tracking-wider", view.id === t.id ? "text-white/80" : "text-ink-soft")}>{t.dept}{p ? ` · ${p.sent.slice(11)}` : ""}</span>
              <span className="text-xs font-semibold">{t.who}{p ? <span className={cx("font-normal", view.id === t.id ? "text-white/85" : "text-ink-soft")}> · {p.channel}</span> : null}</span>
            </button>
          );
        })}
      </div>
      <section aria-label="Message" className={cx("flex flex-col gap-2 rounded-2xl border border-brand/40 bg-white p-2.5 shadow-card", FILL)}>
        {push ? (
          <>
            <AnswerCard key={view.id} c={push.card} x={x} push={push} />
            <FollowUp key={`f-${view.id}`} q={push.followUp.q} c={push.followUp.card} x={x} at={ACT + 6000} />
          </>
        ) : (
          <>
            <AnswerCard key="mcp" c={m.answers.mcp} x={x} />
            <div className="grid gap-2 text-xs lg:grid-cols-3" style={reveal(x, 1600)}>
              <pre aria-label="MCP subscribe call" className="overflow-hidden whitespace-pre-wrap break-words rounded-lg bg-ink p-2 font-mono text-[10.5px] leading-snug text-white">{JSON.stringify(m.answers.mcpSubscribe, null, 1)}</pre>
              <pre aria-label="MCP tool call" className="overflow-hidden whitespace-pre-wrap break-words rounded-lg bg-ink p-2 font-mono text-[10.5px] leading-snug text-white">{JSON.stringify(m.answers.mcpCall, null, 1)}</pre>
              <p className="rounded-lg border border-paper-line bg-paper px-2 py-1.5 text-ink">An AI agent can <b>subscribe</b> to the same signals or <b>ask</b> through <T k="MCP" /> on Rohan&apos;s behalf, and gets the same grounded answer, evidence, trust badge and access rules. <b>Same graph, three departments, four levels, four different messages.</b></p>
            </div>
          </>
        )}
      </section>
      {push?.quiet && <p className="shrink-0 text-[11px] text-ink-soft">Quiet when it should be: {push.quiet}</p>}
      <HevoAdds n={6} x={at("a-mcp")} />
    </div>
  );
}
