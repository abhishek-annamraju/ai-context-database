"use client";
/** Step 2: the connectors Hevo already runs. Kept short: this is the part that exists today. */
import { reveal, useSceneTime } from "@/components/demo-player/clock";
import type { Model } from "@/lib/demos/hevo/model";
import { STEP_SCENES, type HSceneId } from "@/lib/demos/hevo/script";
import { num, when } from "@/lib/demos/hevo/types";
import { Chip, FILL, Head, HevoAdds, SCREEN, T, TrustBadge } from "./Parts";

export function SourcesStep({ scene, m }: { scene: HSceneId; m: Model }) {
  const at = useSceneTime(STEP_SCENES[2], scene);
  const a = at("s-grid");
  return (
    <div className={SCREEN}>
      <Head n={2} sub={<>Nine sources into {m.company.destination}, checked at {when(m.sources.asOf)}. This is Hevo&apos;s strength; the demo builds on it, it doesn&apos;t rebuild it.</>} />
      <ul data-cue="connectors" aria-label="Connectors" className={`grid content-start gap-2 sm:grid-cols-2 lg:grid-cols-3 ${FILL}`}>
        {m.sources.connectors.map((c, k) => (
          <li key={c.id} style={reveal(a, k * 120)} className="rounded-xl border border-paper-line bg-white px-2.5 py-2 text-[11px] shadow-card">
            <p className="flex items-center justify-between gap-1.5"><b className="truncate text-sm text-ink">{c.name}</b><TrustBadge s={c.status} label={c.status === "ready" ? "Healthy" : undefined} /></p>
            <p className="text-ink">{c.mode.startsWith("CDC") ? <T k="CDC">{c.mode}</T> : c.mode} · {c.objects.join(", ")}</p>
            <p className="text-ink-soft">Last sync {c.lastSync.slice(11)} · {num(c.eventsPerDay)} events a day</p>
          </li>
        ))}
      </ul>
      <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-xl border border-paper-line bg-paper px-3 py-2 text-xs text-ink" style={reveal(a, 1600)}>
        <Chip tone="cyan">❄️ {m.company.destination}</Chip>
        <span>dbt models: {m.company.models.map((x) => <code key={x} className="mr-1 rounded bg-white px-1 font-mono text-[11px]">{x}</code>)}</span>
        <span className="min-w-0 flex-1"><b>One detail that matters:</b> change events arrive <b>before</b> transformation. That raw “what just changed” is what context is built from.</span>
      </div>
      <HevoAdds n={2} x={a} />
    </div>
  );
}
