"use client";
import { Suspense } from "react";
import { LearningPanel } from "@/components/steps/LearningPanel";
import { MemoryPanel } from "@/components/steps/MemoryPanel";
import { TabbedStep } from "@/components/steps/TabbedStep";
import { Spinner } from "@/components/ui";
import { useApp } from "@/lib/client/store";

export default function LearnPage() {
  const { progress } = useApp();
  return (
    <Suspense fallback={<Spinner />}>
      <TabbedStep slug="learn" step={7} title="Learning & memory" hint="Rate an answer and run consolidation to finish this step."
        intro="Feedback turns into checked rules you approve; memory keeps what's used close at hand. Below the tabs: the proof, accuracy as context grows."
        tabs={[
          { id: "feedback", label: "Feedback & learning", done: (progress?.up ?? 0) + (progress?.down ?? 0) > 0, panel: <LearningPanel /> },
          { id: "memory", label: "Memory tiers & proof", done: !!progress?.consolidated, panel: <MemoryPanel /> },
        ]} />
    </Suspense>
  );
}
