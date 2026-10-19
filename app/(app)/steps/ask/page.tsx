"use client";
import { Suspense } from "react";
import { AnswerPanel } from "@/components/steps/AnswerPanel";
import { RetrievalPanel } from "@/components/steps/RetrievalPanel";
import { TabbedStep } from "@/components/steps/TabbedStep";
import { Spinner } from "@/components/ui";
import { useApp } from "@/lib/client/store";

export default function AskPage() {
  const { progress } = useApp();
  return (
    <Suspense fallback={<Spinner />}>
      <TabbedStep slug="ask" step={6} title="Retrieval & answer" hint="Ask a question to finish this step."
        intro="See how a question finds the context it needs, then the SQL, the checks and the answer, or an honest “I don't know”."
        tabs={[
          { id: "retrieval", label: "Routing & retrieval", panel: <RetrievalPanel /> },
          { id: "answer", label: "Answer & checks", done: (progress?.queries ?? 0) > 0, panel: <AnswerPanel /> },
        ]} />
    </Suspense>
  );
}
