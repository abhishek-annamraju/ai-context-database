"use client";
/**
 * Step 6: proactive intelligence. Nex, the context layer's voice, tells six people in five
 * departments what changed, on their channel, at their time. Each message is kept short: the point,
 * why now, what to do, and the evidence on the side. Anyone can still ask Nex a follow-up, and an AI
 * agent can subscribe or ask through MCP.
 */
import { useState } from "react";
import { cx, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import type { Card } from "@/lib/demos/hevo/answer";
import type { Model } from "@/lib/demos/hevo/model";
import type { Push } from "@/lib/demos/hevo/proactive";
import { STEP_SCENES, type HSceneId } from "@/lib/demos/hevo/script";
import { Chip, FILL, Head, HevoAdds, SCREEN, T, TrustBadge, type Tone } from "./Parts";

/** One tab per person, labelled by role; the department is kept for screen readers. */
const TABS: { id: "rep" | "manager" | "marketing" | "cfo" | "procurement" | "de" | "mcp"; role: string; dept: string; scene: HSceneId; cue: string }[] = [
  { id: "rep", role: "Sales Rep", dept: "Sales", scene: "a-rep", cue: "ask-rep" },
  { id: "manager", role: "Sales Manager", dept: "Sales", scene: "a-mgr", cue: "ask-mgr" },
  { id: "marketing", role: "Marketing", dept: "Marketing", scene: "a-mkt", cue: "ask-mkt" },
  { id: "cfo", role: "CFO", dept: "Leadership", scene: "a-cfo", cue: "ask-cfo" },
  { id: "procurement", role: "Procurement", dept: "Procurement", scene: "a-proc", cue: "ask-proc" },
  { id: "de", role: "Data Engineer", dept: "Data team", scene: "a-de", cue: "ask-de" },
  { id: "mcp", role: "AI agent", dept: "Agents", scene: "a-mcp", cue: "ask-mcp" },
];
const SRC: Record<string, Tone> = { Stripe: "violet", Zendesk: "amber", Fathom: "cyan", Salesforce: "indigo", LaunchDarkly: "rose", Pipeline: "teal", Lineage: "teal" };
const first = (name: string) => name.split(" ")[0];

const NexSays = () => <Chip tone="violet" className="shrink-0"><span aria-hidden className="mr-1">✦</span>Nex says</Chip>;

/** The side column: trust, evidence (3, then more), and what this person can't see. */
function Side({ c, x }: { c: Card; x: number }) {
  const [all, setAll] = useState(false);
  const ev = all ? c.evidence : c.evidence.slice(0, 3);
  return (
    <aside aria-label="Trust and evidence" className="min-w-0 space-y-2.5 lg:border-l lg:border-paper-line lg:pl-4" style={reveal(x, 1100)}>
      <div className="flex flex-wrap gap-1.5"><TrustBadge s={c.trust.status} /><Chip tone={c.confidence.level === "High" ? "teal" : "amber"} title={c.confidence.why}>Confidence: {c.confidence.level}</Chip></div>
      <p className="line-clamp-2 text-[11px] text-ink-soft" title={c.trust.note}>{c.trust.note}</p>
      <div>
        <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-ink-soft">Evidence ({c.evidence.length})</p>
        <ul className="space-y-1 text-xs">{ev.map((e) => <li key={e.ref} className="flex min-w-0 items-center gap-1.5" title={`${e.ref}: ${e.text}`}><Chip tone={SRC[e.source] ?? "ink"} className="shrink-0">{e.source}</Chip><span className="truncate text-ink">{e.text}</span></li>)}</ul>
        {c.evidence.length > 3 && <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="mt-1 min-h-[24px] text-xs font-semibold text-brand-deep hover:underline">{all ? "Show less" : `+ ${c.evidence.length - 3} more`}</button>}
      </div>
      <p className="line-clamp-2 text-[11px] text-ink-soft" title={c.hidden}><span aria-hidden>🔒 </span><b className="text-ink">Hidden from {first(c.askerName)}:</b> {c.hidden}</p>
    </aside>
  );
}

/** A short box that opens to the full text: the Rep's talk track or the note to Finance. */
function Extra({ label, text }: { label: string; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="block w-full rounded-xl bg-tint-teal-soft px-3 py-1.5 text-left text-xs text-tint-teal-ink">
      <b>{label}</b> <span className={open ? "" : "line-clamp-1"}>{text}</span>
    </button>
  );
}

/** One message from Nex. */
function NexMessage({ p, x }: { p: Push; x: number }) {
  const c = p.card;
  const [asked, setAsked] = useState(false);
  const showAnswer = asked || x >= ACT + 6000;
  return (
    <article aria-label={`Nex's message to ${c.askerName}`} className="flex h-full min-h-0 flex-col gap-3">
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0 space-y-2.5">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-soft"><NexSays /><span>to <b className="text-ink">{c.askerName}</b> · {c.askerRole} · {p.channel} · {p.sent.slice(11)}</span></p>
          {p.held && <p><Chip tone="amber" title={p.held.why}><span aria-hidden className="mr-1">⏸</span>Held {p.scheduled.slice(11)} → {p.held.until.slice(11)} until revenue was verified</Chip></p>}
          {p.alerts && <p className="flex flex-wrap gap-1.5">{p.alerts.map((a, k) => <Chip key={a.ts} tone={k === 0 ? "rose" : "teal"} title={k === 0 && p.quiet ? `${a.text} ${p.quiet}` : a.text}>{a.ts.slice(11)} {k === 0 ? "alert" : "update"}</Chip>)}</p>}
          <p data-cue="answer" className="line-clamp-3 text-[15px] font-semibold leading-snug text-ink" style={reveal(x, 300)}>{c.answer}</p>
          <p className="line-clamp-2 text-xs text-ink-soft"><b className="text-ink">Why now:</b> {p.why}</p>
          {c.points.length > 0 && <ul className="space-y-1 text-[13px] text-ink" style={reveal(x, 900)}>{c.points.slice(0, 3).map((t) => <li key={t} className="line-clamp-1" title={t}>{t}</li>)}</ul>}
          <div className="space-y-2" style={reveal(x, 1500)}>
            {c.talkTrack && <Extra label="Talk track:" text={c.talkTrack} />}
            {c.note && <Extra label="Note for Finance:" text={c.note.replace(/^To Finance: /, "")} />}
            {c.action && <p className="inline-flex max-w-full rounded-full bg-brand-soft px-3 py-1 text-xs text-ink"><span className="line-clamp-1"><b>Do next:</b> {c.action.text}</span></p>}
          </div>
        </div>
        <Side c={c} x={x} />
      </div>
      <div data-cue="follow-up" className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-t border-paper-line pt-2.5 text-xs">
        <span className="font-semibold text-ink-soft">Ask Nex:</span>
        <button type="button" aria-expanded={showAnswer} onClick={() => setAsked(true)} className="min-h-[28px] rounded-full border border-brand/40 bg-white px-3 font-semibold text-brand-deep hover:bg-brand-soft">“{p.followUp.q}”</button>
        {showAnswer && <span role="status" className="min-w-0 flex-1 truncate text-ink" title={p.followUp.card.answer}>→ {p.followUp.card.answer}</span>}
      </div>
    </article>
  );
}

/** The agent's view: the same answer, asked or subscribed through MCP. */
function AgentView({ m, x }: { m: Model; x: number }) {
  const c = m.answers.mcp, sub = m.answers.mcpSubscribe.arguments, call = m.answers.mcpCall.arguments;
  return (
    <article aria-label="Nex's answer to an AI agent" className="grid h-full min-h-0 gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="min-w-0 space-y-2.5">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-soft"><NexSays /><span>to an AI agent acting for <b className="text-ink">{c.askerName}</b> · via <T k="MCP" /></span></p>
        <div className="space-y-1.5 text-xs" style={reveal(x, 300)}>
          <p aria-label="MCP subscribe call" className="truncate rounded-lg bg-ink px-2.5 py-1.5 font-mono text-[11px] text-white">context.subscribe(topics: {sub.topics.join(", ")})</p>
          <p aria-label="MCP tool call" className="truncate rounded-lg bg-ink px-2.5 py-1.5 font-mono text-[11px] text-white">context.ask(“{call.question}”)</p>
        </div>
        <p className="line-clamp-3 text-[15px] font-semibold leading-snug text-ink" style={reveal(x, 900)}>{c.answer}</p>
        <p className="text-[13px] text-ink" style={reveal(x, 1300)}>The same grounded answer Rohan got at 09:00, with the same evidence, trust badge and access rules. <b>Same graph, five departments, six people, six different messages.</b></p>
      </div>
      <Side c={c} x={x} />
    </article>
  );
}

export function ProactiveStep({ scene, m, onPause }: { scene: HSceneId; m: Model; onPause: () => void }) {
  const at = useSceneTime(STEP_SCENES[6], scene);
  const [pick, setPick] = useState<string | null>(null);
  const view = TABS.find((t) => t.id === pick) ?? TABS.find((t) => t.scene === scene) ?? TABS[0];
  const x = pick ? Infinity : at(view.scene);
  const push = m.proactive.find((p) => p.id === view.id);
  return (
    <div className={cx(SCREEN, "!gap-3")}>
      <Head n={6} sub={<>Nex, the context layer&apos;s voice, tells each person what changed: on their channel, at their time.</>} />
      <div role="tablist" aria-label="Nex's messages on Monday" className="flex shrink-0 gap-1.5 overflow-x-auto lg:grid lg:grid-cols-7">
        {TABS.map((t) => {
          const p = m.proactive.find((x) => x.id === t.id);
          const on = view.id === t.id;
          return (
            <button key={t.id} type="button" role="tab" data-cue={t.cue} aria-selected={on} onClick={() => { onPause(); setPick(t.id); }}
              className={cx("flex min-h-[38px] min-w-0 shrink-0 flex-col items-start justify-center rounded-xl px-2.5 text-left leading-tight transition-colors lg:shrink", on ? "bg-brand text-white shadow-card" : "bg-white text-ink ring-1 ring-paper-line hover:bg-brand-soft")}>
              <span className={cx("max-w-full truncate text-[10px] font-bold uppercase tracking-wider", on ? "text-white/85" : "text-ink-soft")}>{t.role}</span>
              <span className="max-w-full truncate text-[13px] font-semibold">{p ? `${first(p.name)} · ${p.sent.slice(11)}` : "via MCP"}</span>
              <span className="sr-only">{`, ${t.dept}`}{p ? `, ${p.channel}` : ""}</span>
            </button>
          );
        })}
      </div>
      <section aria-label="Message" className={cx("rounded-2xl border border-paper-line bg-white p-4 shadow-card", FILL)}>
        {push ? <NexMessage key={view.id} p={push} x={x} /> : <AgentView m={m} x={x} />}
      </section>
      <HevoAdds n={6} x={at("a-mcp")} />
    </div>
  );
}
