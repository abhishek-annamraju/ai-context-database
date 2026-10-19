"use client";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { PageActions } from "@/components/PageActions";
import { Badge, Button, Card, ErrorNote, PageHeader, Spinner, Stat, cx } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useApp } from "@/lib/client/store";
import { useApi } from "@/lib/client/useApi";
import type { HealthReport } from "@/lib/engine/health";
import type { ModelView } from "@/lib/model/service";

interface Overview { ladder: { first: { correct: number; total: number }; last: { correct: number; total: number } } | null; queries: number; loadedDocs: number; consolidated: boolean }

/** Step 8: everything that has to be true before people rely on it, in one place. */
export default function LaunchPage() {
  const model = useApi<ModelView>("/api/model");
  const health = useApi<HealthReport>("/api/health");
  const over = useApi<Overview>("/api/overview");
  const { refreshProgress } = useApp();
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const m = model.data;
  const approvedV = m?.versions.find((v) => v.kind === "approved");
  const acknowledged = (approvedV?.summary.acknowledged as { title: string }[] | undefined) ?? [];
  const noOwner = m ? m.model.items.filter((i) => i.status !== "superseded" && (i.required || i.criticality === "critical") && !i.owner) : [];
  const changed = m?.changedSinceApproved;
  const pendingChanges = changed ? changed.added.length + changed.removed.length + changed.changed.length : 0;

  const launch = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/model", { method: "POST", json: { op: "launch" } });
      await Promise.all([model.reload(), refreshProgress()]);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const checks: { ok: boolean; label: string; detail: string; href: string }[] = m ? [
    { ok: !!m.approved, label: "Context database approved", detail: m.approved ? `Version ${m.approved}${pendingChanges ? `, with ${pendingChanges} unapproved ${pendingChanges === 1 ? "change" : "changes"} since` : ""}` : "No approved version yet", href: "/steps/model" },
    { ok: m.readiness.counts.blocker === 0, label: "No blocking gaps", detail: `${m.readiness.covered} of ${m.readiness.total} questions covered, ${m.readiness.counts.blocker} blocking`, href: "/steps/model?view=readiness" },
    { ok: (over.data?.loadedDocs ?? 0) > 0, label: "Context extracted from sources", detail: over.data?.loadedDocs ? `${over.data.loadedDocs} documents read` : "Nothing extracted yet", href: "/steps/context" },
    { ok: !!health.data && !health.data.issues.some((i) => i.kind === "conflict"), label: "No unresolved conflicts", detail: health.data ? `Health score ${health.data.score}` : "Checking…", href: "/steps/messiness?tab=health" },
    { ok: (over.data?.queries ?? 0) > 0, label: "Answers tried and checked", detail: `${over.data?.queries ?? 0} questions asked`, href: "/steps/ask?tab=answer" },
    { ok: !!over.data?.consolidated, label: "Memory consolidated", detail: over.data?.consolidated ? "Done" : "Not yet run", href: "/steps/learn?tab=memory" },
  ] : [];

  return (
    <>
      <PageHeader step={8} title="Review & launch" intro="Final readiness, known limitations, who owns what, and the approved model, before people rely on the answers." todo="Check each item, then mark the workspace ready." />
      <PageActions>
        <Link href="/steps/learn" className="inline-flex min-h-[44px] items-center rounded-xl px-2 text-sm text-ink-soft hover:bg-brand-soft hover:text-ink">← Step 7: Learning & memory</Link>
        {m?.launched ? <Badge tone="ok">Ready since {String(m.launched.at).slice(0, 10)}</Badge> : <Button variant="primary" className="min-h-[44px]" disabled={busy || !m?.approved} onClick={launch}>{busy ? "Saving…" : "Mark ready to launch"}</Button>}
      </PageActions>
      <ErrorNote error={error ?? model.error} />
      {!m ? <Spinner /> : (
        <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
          <Card title="Readiness checklist">
            <ul className="divide-y divide-paper-line">
              {checks.map((c) => (
                <li key={c.label} className="flex items-center gap-3 py-3">
                  <span aria-hidden className={cx("grid h-7 w-7 shrink-0 place-items-center rounded-full text-white", c.ok ? "bg-ok" : "bg-warn")}><Icon name={c.ok ? "check" : "warn"} className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1"><span className="block font-medium text-ink">{c.label}<span className="sr-only">{c.ok ? " (done)" : " (not yet)"}</span></span><span className="block text-sm text-ink-soft">{c.detail}</span></span>
                  {!c.ok && <Link href={c.href} className="text-sm font-medium text-brand-deep hover:underline">Fix →</Link>}
                </li>
              ))}
            </ul>
            {!m.approved && <p className="mt-3 text-sm text-ink-soft">Launch needs an approved context database. <Link href="/steps/model" className="font-medium text-brand-deep hover:underline">Review it in Step 2</Link>.</p>}
          </Card>
          <div className="space-y-5">
            <Card title="Accuracy">
              {over.data?.ladder ? (
                <div className="grid grid-cols-2 gap-3">
                  <Stat label="Schema only" value={`${over.data.ladder.first.correct}/${over.data.ladder.first.total}`} hint="questions answered correctly" />
                  <Stat label="With full context" value={`${over.data.ladder.last.correct}/${over.data.ladder.last.total}`} hint="on the evaluation set" />
                </div>
              ) : <p className="text-sm text-ink-soft">No accuracy ladder yet. <Link href="/steps/learn?tab=memory" className="text-brand-deep hover:underline">Run it in Step 7</Link>.</p>}
            </Card>
            <Card title="Known limitations">
              <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
                {acknowledged.map((a) => <li key={a.title}>{a.title} <span className="text-ink-soft">(acknowledged at approval)</span></li>)}
                {m.readiness.questions.filter((q) => !q.covered).map((q) => <li key={q.text}>Not fully covered: “{q.text}”</li>)}
                {m.proposals.length > 0 && <li>{m.proposals.length} suggested {m.proposals.length === 1 ? "change is" : "changes are"} waiting for review</li>}
                {pendingChanges > 0 && <li>{pendingChanges} model {pendingChanges === 1 ? "change isn't" : "changes aren't"} approved yet</li>}
                <li>Sources in this demo are simulated connectors over generated data.</li>
                {!acknowledged.length && !m.readiness.questions.some((q) => !q.covered) && !m.proposals.length && !pendingChanges && <li>Nothing else open.</li>}
              </ul>
            </Card>
            <Card title="Governance">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-ink-soft">Approved versions</dt><dd className="font-semibold text-ink">{m.versions.filter((v) => v.kind === "approved").length}</dd></div>
                <div><dt className="text-ink-soft">Last approved by</dt><dd className="font-semibold text-ink">{approvedV ? `${approvedV.actor ?? "—"}, ${String(approvedV.at).slice(0, 10)}` : "—"}</dd></div>
                <div><dt className="text-ink-soft">Critical items without an owner</dt><dd className={cx("font-semibold", noOwner.length ? "text-warn" : "text-tint-teal-ink")}>{noOwner.length}</dd></div>
                <div><dt className="text-ink-soft">Ready to launch</dt><dd className="font-semibold text-ink">{m.launched ? `Yes, by ${m.launched.by ?? "—"}` : "Not yet"}</dd></div>
              </dl>
              <Link href="/steps/model?view=governance" className="mt-3 inline-block text-sm font-medium text-brand-deep hover:underline">Owners and approvals →</Link>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
