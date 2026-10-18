"use client";
import Link from "next/link";
import { neighbours, stepDone, type StepSlug } from "@/lib/journey";
import { useApp } from "@/lib/client/store";

/** Where next: one primary action (the next step), previous as a quiet link. */
export function StepFooter({ slug, hint }: { slug: StepSlug; hint?: string }) {
  const { progress, visited } = useApp();
  const { prev, next, current } = neighbours(slug);
  const done = stepDone(slug, progress, visited);
  return (
    <nav aria-label="Step navigation" className="mt-10 flex flex-col-reverse gap-3 border-t border-paper-line pt-5 sm:flex-row sm:items-center sm:justify-between">
      {prev ? <Link href={`/steps/${prev.slug}`} className="text-sm text-ink-soft hover:text-ink">← Step {prev.n}: {prev.short}</Link> : <Link href="/" className="text-sm text-ink-soft hover:text-ink">← Overview</Link>}
      <div className="flex flex-col items-stretch gap-1 sm:items-end">
        <span className="text-xs text-ink-faint">{done ? `Step ${current.n} done.` : hint ?? `Finish step ${current.n}, or move on whenever you like.`}</span>
        {next ? (
          <Link href={`/steps/${next.slug}`} className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-[#162c49]">
            Next: Step {next.n} · {next.title} →
          </Link>
        ) : (
          <Link href="/" className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white">Back to overview →</Link>
        )}
      </div>
    </nav>
  );
}

/** Steps 6–9 need extracted context; say so instead of looking broken. */
export function NeedsContext() {
  const { progress } = useApp();
  if (!progress || progress.loadedDocs > 0) return null;
  return (
    <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
      No documents extracted yet, so answers can only use the database schema. <Link href="/steps/context" className="font-medium underline">Extract context in Step 4</Link> to see the difference.
    </div>
  );
}
