import type { Metadata } from "next";
import { Review } from "@/components/ui-flaws/Review";

export const metadata: Metadata = {
  title: "UI flaws · AI Context Database",
  description: "A design review of every page in the 8-step journey: squint test, five-second test, and each flaw with its fix.",
  robots: { index: false },
};

/** Public, like /demo: screenshots and notes only, no workspace data (see middleware.ts). */
export default function ShowUiFlawsPage() {
  return <Review />;
}
