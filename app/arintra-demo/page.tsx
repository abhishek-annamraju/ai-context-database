import type { Metadata } from "next";
import { ArintraDemo } from "@/components/arintra-demo/ArintraDemo";
import { loadLakeview } from "@/lib/demos/arintra/load";
import { buildModel } from "@/lib/demos/arintra/model";

export const metadata: Metadata = {
  title: "Context-Aware Medical Coding: How a Hospital's Own Knowledge Makes AI Coding Safe and Accurate",
  description: "A concept demo by Abhishek Annamraju. All data is synthetic.",
  robots: { index: false },
};

// The synthetic files are read, and everything worked out, once at build time.
export const dynamic = "force-static";

/** Public: no sign-in and no workspace data, only a made-up hospital's synthetic records (see middleware.ts). */
export default function ArintraDemoPage() {
  return <ArintraDemo m={buildModel(loadLakeview())} />;
}
