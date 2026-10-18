"use client";
import Link from "next/link";
import { neighbours, stepDone, type StepSlug } from "@/lib/journey";
import { useApp } from "@/lib/client/store";
import { PageActions } from "./PageActions";

/** Where next: one primary action (the next step), previous as a quiet link. Lives in the sticky top bar. */
export function StepFooter({ slug, hint }: { slug: StepSlug; hint?: string }) {
  const { progress, visited } = useApp();
  const { prev, next, current } = neighbours(slug);
  const done = stepDone(slug, progress, visited);
  return (
    <PageActions>
      <nav aria-label="Step navigation" className="flex min-w-0 flex-1 items-center justify-between gap-3">
        {prev ? <Link href={`/steps/${prev.slug}`} className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl px-2 text-sm text-ink-soft hover:bg-brand-soft hover:text-ink">← <span className="ml-1 hidden sm:inline">Step {prev.n}: {prev.short}</span><span className="sr-only sm:hidden">Step {prev.n}: {prev.short}</span></Link> : <Link href="/" className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl px-2 text-sm text-ink-soft hover:bg-brand-soft hover:text-ink">← Overview</Link>}
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden truncate text-xs text-ink-soft xl:inline">{done ? `Step ${current.n} done.` : hint ?? `Finish step ${current.n}, or move on whenever you like.`}</span>
          {next ? (
            <Link href={`/steps/${next.slug}`} className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-brand px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-deep">
              <span className="sm:hidden">Next: Step {next.n} →</span>
              <span className="hidden sm:inline">Next: Step {next.n} · {next.title} →</span>
            </Link>
          ) : (
            <Link href="/" className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-brand px-4 py-2 text-sm font-medium text-white">Back to overview →</Link>
          )}
        </div>
      </nav>
    </PageActions>
  );
}

/** Steps 6–9 need extracted context; say so instead of looking broken. */
export function NeedsContext() {
  const { progress } = useApp();
  if (!progress || progress.loadedDocs > 0) return null;
  return (
    <div className="mb-5 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn" role="status">
      No documents extracted yet, so answers can only use the database schema. <Link href="/steps/context" className="font-medium underline">Extract context in Step 4</Link> to see the difference.
    </div>
  );
}
