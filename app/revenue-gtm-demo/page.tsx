import type { Metadata } from "next";
import { RevenueDemo } from "@/components/revenue-demo/RevenueDemo";
import { llmAvailable } from "@/lib/ai/claude";
import { DATA } from "@/lib/demos/revenue/data";
import { validate } from "@/lib/demos/revenue/schema";

export const metadata: Metadata = {
  title: "Revenue demo · AI Context Database",
  description: "A context layer for sales and revenue teams: generic AI against the Revenue Context Assistant on a forecast week with 10 planted traps, with sources for every line.",
};

// Built once: the seed data is checked here, so a broken record fails the build, not the visitor.
export const dynamic = "force-static";

/** Public: no sign-in and no workspace data, only a fictional company's synthetic records (see middleware.ts). */
export default function RevenueDemoPage() {
  validate(DATA);
  return <RevenueDemo live={llmAvailable()} />;
}
