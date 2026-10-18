"use client";
import Link from "next/link";
import { useApp } from "@/lib/client/store";

/** Steps 3–9 work on the draft model; say so until a version is approved. */
export function ModelBanner() {
  const { progress } = useApp();
  if (!progress || progress.modelApproved) return null;
  return (
    <div role="status" className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-tint-violet-line bg-tint-violet-soft px-4 py-2.5 text-sm text-ink">
      <span><strong className="text-tint-violet-ink">Context database not approved yet.</strong> This step uses the current draft.</span>
      <Link href="/steps/model" className="font-medium text-brand-deep underline-offset-2 hover:underline">Review it in Step 2 →</Link>
    </div>
  );
}
