"use client";
/**
 * /hevo-demo: "From Pipes to Context", a prototype idea for a context layer on top of data pipelines,
 * played on the shared demo player like the other demos. Every screen reads the model worked out at
 * build time from content/hevo/kitebase, so nothing calls an AI service or a live connector.
 */
import { useEffect, useMemo, useState } from "react";
import { Player } from "@/components/demo-player/Player";
import type { Model } from "@/lib/demos/hevo/model";
import { END_LINE, H_STEPS, KEY_STEP, beats as makeBeats } from "@/lib/demos/hevo/script";
import { ProactiveStep } from "./ProactiveStep";
import { DiscoverStep } from "./DiscoverStep";
import { HealthStep } from "./HealthStep";
import { LaunchStep } from "./LaunchStep";
import { LearnStep } from "./LearnStep";
import { SourcesStep } from "./SourcesStep";
import { StructureStep } from "./StructureStep";
import { TagStep } from "./TagStep";

export const SUBTITLE = "A prototype idea for Hevo's Context Graph, built on synthetic data";

/** Phones (and very short windows) scroll the stage; wider screens get each moment laid out to fit it exactly. */
function useNarrow() {
  const [n, setN] = useState(false);
  useEffect(() => {
    const q = matchMedia("(max-width: 639px)"), on = () => setN(q.matches);
    on(); q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return n;
}

export function HevoDemo({ m }: { m: Model }) {
  const beats = useMemo(() => makeBeats(m), [m]);
  const narrow = useNarrow();
  return (
    <Player
      title={<>From Pipes to Context: <span className="hidden font-sans text-sm font-normal text-ink-soft md:inline">{SUBTITLE}</span></>}
      tagline={END_LINE} steps={H_STEPS} beats={beats} keyStep={KEY_STEP} skipLabel="Skip to Step 6: proactive intelligence"
      cover={{ emoji: "🪁", title: "From Pipes to Context", text: `${SUBTITLE}, by Abhishek Annamraju. One made-up company, Kitebase, and one week of its data, through 8 steps: who needs what, can they trust it, and what should they do.` }}
      endNote="Not affiliated with Hevo Data. Kitebase, its customers, people, ids and numbers are all made up. Connector names refer to public products; no live service or AI model is called. Every answer is worked out in advance from the synthetic files."
      endActions={() => (
        <div className="mb-1 w-full max-w-2xl space-y-1.5 text-sm text-white/95">
          <p>“The pipeline layer sees what happens to data first. This turns that into answers for every role, from the CEO to the L1 data engineer.”</p>
          <p className="text-white/85">“I built 150+ production agents and a 35+ agent knowledge bank with 70+ data-cleaning stages. This is the same machinery, pointed at Hevo&apos;s best asset.”</p>
        </div>
      )}
      fullStep={() => !narrow}
      headerExtra={<span className="hidden shrink-0 rounded-full bg-tint-amber-soft px-2.5 py-1 text-xs font-semibold text-tint-amber-ink sm:inline-flex">Synthetic data only</span>}
      renderScreen={(scene, step, ctl) => {
        const id = scene.id;
        switch (step) {
          case 1: return <DiscoverStep key={id} scene={id} m={m} onPause={ctl.pause} />;
          case 2: return <SourcesStep key={id} scene={id} m={m} />;
          case 3: return <StructureStep key={id} scene={id} m={m} />;
          case 4: return <TagStep key={id} scene={id} m={m} onPause={ctl.pause} />;
          case 5: return <HealthStep key={id} scene={id} m={m} />;
          case 6: return <ProactiveStep key={id} scene={id} m={m} onPause={ctl.pause} />;
          case 7: return <LearnStep key={id} scene={id} m={m} />;
          default: return <LaunchStep key={id} scene={id} m={m} />;
        }
      }} />
  );
}
