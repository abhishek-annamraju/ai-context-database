"use client";
/** Step 3: the five layers, Acme's ids linked into one company, and Acme's week as a timeline. */
import { cx, reveal, useSceneTime } from "@/components/demo-player/clock";
import type { Model } from "@/lib/demos/hevo/model";
import { STEP_SCENES, type HSceneId } from "@/lib/demos/hevo/script";
import { dayName, num } from "@/lib/demos/hevo/types";
import { Chip, FILL, Head, HevoAdds, Panel, SCREEN, T, type Tone } from "./Parts";

const SRC: Record<string, Tone> = { Stripe: "violet", Zendesk: "amber", Fathom: "cyan", LaunchDarkly: "rose" };

export function StructureStep({ scene, m }: { scene: HSceneId; m: Model }) {
  const at = useSceneTime(STEP_SCENES[3], scene);
  const a = at("st-layers"), b = at("st-identity"), c = at("st-timeline");
  const L = m.structure.layers, acme = m.structure.acme, idn = m.structure.identity;
  const layers: [string, string, string, string][] = [
    ["🏢 Business entities", L.entities.map(([k, v]) => `${num(v)} ${k.toLowerCase()}`).join(" · "), "Acme Corp", ""],
    ["⏱️ Change events", `${num(L.events)} events in 16 days, from every source`, "Payment declined, Fri 10:00", ""],
    ["🔗 Pipeline and trust", `${L.lineage} nodes from source to dashboard`, "subscriptions → fct_revenue → CFO dashboard", "lineage"],
    ["📚 Knowledge", `${L.knowledge} calls, tickets and definitions`, "Fathom: “payment failed twice”", ""],
    ["👥 People and roles", `${L.people} people in ${L.roles} roles`, "Rohan owns Acme; the CFO owns revenue", ""],
  ];
  const ids: [string, string, string][] = [["Stripe", acme.ids.stripe ?? "", acme.how.stripe ?? ""], ["Salesforce", acme.ids.sf ?? "", acme.how.sf ?? ""], ["Postgres", acme.ids.pg, "the org itself"], ["Zendesk", String(acme.ids.zd ?? ""), acme.how.zd ?? ""]];
  return (
    <div className={SCREEN}>
      <Head n={3} sub="Every piece of information has its place: five layers, linked to each other, so one question can cross all of them." />
      <div className={cx("grid gap-2 lg:grid-cols-[1.15fr_1fr]", FILL)}>
        <Panel title="Five layers" x={a} cue="layers" className="min-h-0">
          <ul className="space-y-1">
            {layers.map(([name, what, ex, term], k) => (
              <li key={name} style={reveal(a, k * 250)} className="rounded-xl border border-paper-line bg-white px-2 py-1 text-[11px]">
                <p className="flex flex-wrap items-baseline justify-between gap-x-2"><b className="text-sm text-ink">{term ? <T k={term}>{name}</T> : name}</b><span className="text-ink-soft">e.g. {ex}</span></p>
                <p className="truncate text-ink" title={what}>{what}</p>
              </li>
            ))}
          </ul>
        </Panel>
        <div className="grid min-h-0 gap-2">
          <Panel title={<T k="identity linking">Identity linking</T>} x={b} cue="identity">
            <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-2 text-[11px]">
              <ul className="space-y-0.5">{ids.map(([sys, v, how], k) => <li key={sys} style={reveal(b, k * 250)} className="flex min-w-0 items-center gap-1"><Chip tone="ink" className="w-20 justify-center">{sys}</Chip><code className="truncate font-mono text-[10.5px] text-ink">{v}</code><span className="hidden shrink-0 text-ink-soft xl:inline">by {how}</span></li>)}</ul>
              <span aria-hidden className="text-lg text-ink-soft">→</span>
              <div className="rounded-xl border-2 border-brand/50 bg-brand-soft px-2.5 py-1.5 text-center" style={reveal(b, 1100)}><p className="text-sm font-bold text-ink">{acme.name}</p><p className="text-ink">{acme.domain}</p></div>
            </div>
            <p className="mt-1 text-[11px] text-ink" style={reveal(b, 1500)}><b>{idn.linked} of {idn.total}</b> accounts link on their own. <b>{idn.suggested}</b> are suggested by name for a person to confirm, and {idn.viaFallback} Stripe customers were matched by email domain because their stored org id was stale.</p>
          </Panel>
          <Panel title="Acme's week, from every source" x={c} cue="timeline" className="min-h-0">
            <ol className="space-y-0.5 text-[11px]">{m.structure.timeline.map((e, k) => <li key={e.ref + e.ts} style={reveal(c, k * 180)} className="flex min-w-0 items-center gap-1.5"><span className="w-[4.5rem] shrink-0 tabular-nums text-ink-soft">{dayName(e.ts)} {e.ts.slice(11)}</span><Chip tone={SRC[e.source] ?? "ink"} className="w-24 justify-center">{e.source}</Chip><span className="truncate text-ink" title={e.text}>{e.text}</span></li>)}</ol>
          </Panel>
        </div>
      </div>
      <p className="shrink-0 rounded-xl border-2 border-tint-teal-line bg-tint-teal-soft px-3 py-1.5 text-xs font-semibold text-tint-teal-ink" style={reveal(c, 1500)}>A catalog knows what a table means. This knows what just happened to Acme.</p>
      <HevoAdds n={3} x={c} />
    </div>
  );
}
