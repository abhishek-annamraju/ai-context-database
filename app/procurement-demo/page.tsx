import type { Metadata } from "next";
import { ProcurementDemo } from "@/components/procurement/Player";
import { loadTexts } from "@/lib/procurement/load";

export const metadata: Metadata = {
  title: "Procurement demo · AI Context Database",
  description: "Same AI, same request. The only difference is company knowledge: RFQs and negotiation briefs drafted side by side, with sources.",
};

// The sample documents are read once, at build time.
export const dynamic = "force-static";

/** Public: no sign-in and no workspace data, only a fictional company's synthetic documents (see middleware.ts). */
export default function ProcurementDemoPage() {
  return <ProcurementDemo texts={loadTexts()} />;
}
