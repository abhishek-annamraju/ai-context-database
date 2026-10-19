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
    <div className="min-h-screen bg-hero">
      <header className="mx-auto flex max-w-7xl items-center gap-3 px-4 pt-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/logo.svg" alt="" width={32} height={32} className="h-8 w-8" />
        <div className="min-w-0 flex-1">
          <h1 className="font-serif text-xl font-semibold leading-tight text-ink">AI Context Database</h1>
          <p className="text-sm text-ink-soft">Walkthrough: every page, where to click, what to fill in, and why it matters</p>
        </div>
        <Link href="/" className="inline-flex min-h-[40px] shrink-0 items-center rounded-full bg-brand px-4 text-sm font-semibold text-white shadow-lift hover:bg-brand-deep">Open the app →</Link>
      </header>
      <Player />
    </div>
  );
}
