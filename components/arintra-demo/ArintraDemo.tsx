"use client";
/**
 * /arintra-demo: context-aware medical coding at Lakeview Regional Health (synthetic), played on the
 * shared demo player like /procurement-demo and /revenue-gtm-demo. Every screen reads the model
 * worked out at build time from content/arintra/lakeview, so nothing calls an AI service.
 */
import { useEffect, useMemo, useState } from "react";
import { Player } from "@/components/demo-player/Player";
import type { Model } from "@/lib/demos/arintra/model";
import { A_STEPS, END_LINE, KEY_STEP, beats as makeBeats } from "@/lib/demos/arintra/script";
import { CodingStep } from "./CodingStep";
import { DeidStep } from "./DeidStep";
import { FeedbackStep } from "./FeedbackStep";
import { GateStep } from "./GateStep";
import { IntroStep } from "./IntroStep";
import { KnowledgeStep } from "./KnowledgeStep";
import { SourcesStep } from "./SourcesStep";
import { SummaryStep } from "./SummaryStep";
import { UpdatesStep } from "./UpdatesStep";

/** Phones scroll the stage; wider screens get each moment laid out to fit the stage exactly. */
function useNarrow() {
  const [n, setN] = useState(false);
  useEffect(() => {
    const q = matchMedia("(max-width: 639px)"), on = () => setN(q.matches);
    on(); q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return n;
}

export function ArintraDemo({ m }: { m: Model }) {
  const beats = useMemo(() => makeBeats(m), [m]);
  const narrow = useNarrow();
  return (
    <Player
      title={<>Context-Aware Medical Coding: <span className="hidden font-sans text-sm font-normal text-ink-soft md:inline">A concept demo by Abhishek Annamraju. All data is synthetic.</span></>}
      tagline={END_LINE} steps={A_STEPS} beats={beats} keyStep={KEY_STEP} skipLabel="Skip to Step 5: generic AI vs AI with context"
      cover={{ emoji: "🩺", title: "Lakeview Regional Health", text: "A concept demo by Abhishek Annamraju. All data is synthetic: a made-up hospital, payer, doctor and patient. Watch an AI coder become right for one hospital and one payer, safely." }}
      endNote="Lakeview Regional Health, Summit Health Plan, Dr. Meera Rao, Ravi Kumar and every record here are made up. Code numbers are public; rules are simplified. Every AI output is worked out in advance from the synthetic files; no live AI service is called."
      fullStep={() => !narrow}
      headerExtra={<span className="hidden shrink-0 rounded-full bg-tint-amber-soft px-2.5 py-1 text-xs font-semibold text-tint-amber-ink sm:inline-flex">Synthetic data only</span>}
      renderScreen={(scene, step, ctl) => {
        const id = scene.id;
        switch (step) {
          case 0: return <IntroStep key={id} scene={id} m={m} onStep={ctl.playStep} />;
          case 1: return <SourcesStep key={id} scene={id} m={m} onPause={ctl.pause} />;
          case 2: return <DeidStep key={id} scene={id} m={m} onPause={ctl.pause} />;
          case 3: return <KnowledgeStep key={id} scene={id} m={m} onPause={ctl.pause} />;
          case 4: return <UpdatesStep key={id} scene={id} m={m} onPause={ctl.pause} />;
          case 5: return <CodingStep key={id} scene={id} m={m} onPause={ctl.pause} />;
          case 6: return <GateStep key={id} scene={id} m={m} onPause={ctl.pause} />;
          case 7: return <FeedbackStep key={id} scene={id} m={m} onPause={ctl.pause} />;
          default: return <SummaryStep key={id} scene={id} m={m} />;
        }
      }} />
  );
}
