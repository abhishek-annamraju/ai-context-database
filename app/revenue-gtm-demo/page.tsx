import type { Metadata } from "next";
import { RevenueDemo } from "@/components/revenue-demo/RevenueDemo";
import { llmAvailable } from "@/lib/ai/claude";
import { DATA } from "@/lib/demos/revenue/data";
import { buildRevenueKB } from "@/lib/demos/revenue/kb";
import { validate } from "@/lib/demos/revenue/schema";
import { demoFacts } from "@/lib/demos/revenue/script";

export const metadata: Metadata = {
  title: "Revenue demo · AI Context Database",
  description: "A context layer for sales and revenue teams, played like a video: generic AI against the Revenue Context Assistant on a forecast week with 10 planted traps, with sources for every line.",
};

// Built once: the seed data is checked here (a broken record fails the build, not the visitor),
// and the numbers the walkthrough quotes are worked out here, so the browser doesn't redo them.
export const dynamic = "force-static";

/** Public: no sign-in and no workspace data, only a fictional company's synthetic records (see middleware.ts). */
export default function RevenueDemoPage() {
  validate(DATA);
  return <RevenueDemo facts={demoFacts(buildRevenueKB(DATA))} live={llmAvailable()} />;
}
