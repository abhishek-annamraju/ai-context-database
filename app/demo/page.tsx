import type { Metadata } from "next";
import Link from "next/link";
import { Player } from "@/components/demo/Player";

export const metadata: Metadata = {
  title: "Walkthrough · AI Context Database",
  description: "A guided walkthrough of every page: where to click, what to fill in, and why it matters.",
};

/** Public: no sign-in, no workspace data, just the walkthrough (see middleware.ts). */
export default function DemoPage() {
  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-hero">
      <header className="mx-auto flex w-full max-w-7xl shrink-0 items-center gap-3 px-3 pt-3 sm:px-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/logo.svg" alt="" width={28} height={28} className="h-7 w-7" />
        <h1 className="min-w-0 flex-1 truncate font-serif text-lg font-semibold text-ink">AI Context Database <span className="font-sans text-sm font-normal text-ink-soft">· walkthrough</span></h1>
        <Link href="/revenue-gtm-demo" className="inline-flex min-h-[36px] shrink-0 items-center rounded-full border border-brand/30 bg-white px-3 text-sm font-semibold text-ink hover:bg-brand-soft">Revenue demo</Link>
        <Link href="/" className="inline-flex min-h-[36px] shrink-0 items-center rounded-full bg-brand px-4 text-sm font-semibold text-white shadow-lift hover:bg-brand-deep">Open the app →</Link>
      </header>
      <Player />
    </div>
  );
}
