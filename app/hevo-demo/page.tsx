import type { Metadata } from "next";
import { HevoDemo } from "@/components/hevo-demo/HevoDemo";
import { loadKitebase } from "@/lib/demos/hevo/load";
import { buildModel } from "@/lib/demos/hevo/model";

export const metadata: Metadata = {
  title: "From Pipes to Context",
  description: "A prototype idea for Hevo's Context Graph, built on synthetic data",
  robots: { index: false },
};

// The synthetic files are read, and everything worked out, once at build time.
export const dynamic = "force-static";

/** Public: no sign-in and no workspace data, only a made-up company's synthetic records (see middleware.ts). */
export default function HevoDemoPage() {
  return <HevoDemo m={buildModel(loadKitebase())} />;
}
