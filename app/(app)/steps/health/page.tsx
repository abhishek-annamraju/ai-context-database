"use client";
import { StepFooter } from "@/components/StepFooter";
import { useState } from "react";
import { Badge, Button, Card, Code, ErrorNote, PageHeader, Spinner, Stat } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useApi } from "@/lib/client/useApi";
import type { HealthIssue, HealthReport } from "@/lib/engine/health";

const TONE = { high: "bad", medium: "warn", low: "neutral" } as const;

export default function HealthPage() {
  const { data, error, loading, reload } = useApi<HealthReport>("/api/health");
  const [busy, setBusy] = useState<string | null>(null);
  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try { await fn(); await reload(); } finally { setBusy(null); }
  };
  const review = (id: string, action: string) => act(id + action, () => api("/api/context", { method: "PATCH", json: { id, action } }));
  const resolve = (i: HealthIssue, body: Record<string, unknown>) => act(i.title, () => api("/api/health", { method: "POST", json: { key: i.conflictKey, ...body } }));

  return (
    <>
      <PageHeader step={5} title="Context health check" intro="Conflicts are tested, not guessed: both definitions run on sample data and the outputs are compared." todo="Fix the top items: start with the cost-per-foot conflict." />
      <ErrorNote error={error} />
      {loading && !data ? <Spinner label="Running health rules" /> : data && (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label="Health score" value={<span className={data.score >= 80 ? "text-ok" : data.score >= 50 ? "text-amber-700" : "text-bad"}>{data.score}</span>} hint="100 = nothing to fix" />
            <Stat label="Conflicts" value={data.counts.conflict ?? 0} />
            <Stat label="Here be dragons" value={data.counts.dragons ?? 0} hint="tables with no context" />
            <Stat label="To review" value={(data.counts.low_confidence ?? 0) + (data.counts.pending_review ?? 0)} />
          </div>
          <Card className="mt-5" title="Top 5 fixes">
            {data.topFixes.length ? (
              <ol className="list-decimal space-y-1 pl-5 text-sm">{data.topFixes.map((i, k) => <li key={k}><span className="font-medium">{i.title}</span> — {i.fix}</li>)}</ol>
            ) : <p className="text-sm text-ok">Nothing urgent.</p>}
          </Card>
          <div className="mt-5 space-y-3">
            {data.issues.map((i, k) => (
              <Card key={k}>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={TONE[i.severity]}>{i.severity}</Badge>
                  <Badge>{i.kind.replace("_", " ")}</Badge>
                  <span className="font-medium">{i.title}</span>
                </div>
                <p className="mt-1 text-sm text-ink-soft">{i.detail}</p>
                {i.evidence && (
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    {i.evidence.map((e) => (
                      <div key={e.label} className="rounded-lg bg-paper p-3">
                        <div className="text-xs font-semibold text-ink-soft">{e.label}</div>
                        <div className="my-1 font-serif text-xl">{typeof e.value === "number" ? e.value.toLocaleString("en-US", { maximumFractionDigits: 2 }) : String(e.value)}</div>
                        <Code>{e.sql}</Code>
                      </div>
                    ))}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {i.kind === "conflict" && i.conflictKey && !i.title.startsWith("Resolved") && (
                    <>
                      <Button variant="primary" disabled={!!busy} onClick={() => resolve(i, { mode: "branch", default_scope: null })}>Branch by scope (each team keeps its own)</Button>
                      {i.fragments.map((id) => <Button key={id} disabled={!!busy} onClick={() => resolve(i, { mode: "prefer", prefer: id })}>Prefer {id.split(":").slice(-2).join(":")}</Button>)}
                    </>
                  )}
                  {i.kind === "conflict" && i.title.startsWith("Resolved") && <Button variant="ghost" onClick={() => resolve(i, { mode: "undo" })}>Undo resolution</Button>}
                  {(i.kind === "low_confidence" || i.kind === "pending_review") && i.fragments.map((id) => (
                    <span key={id} className="flex gap-2">
                      <Button variant="ok" disabled={!!busy} onClick={() => review(id, i.kind === "pending_review" ? "approve" : "accept")}>{i.kind === "pending_review" ? "Approve" : "Accept"}</Button>
                      <Button variant="danger" disabled={!!busy} onClick={() => review(id, "reject")}>Reject</Button>
                    </span>
                  ))}
                </div>
                {i.kind !== "conflict" && <p className="mt-2 text-xs text-ink-faint">Fix: {i.fix}</p>}
              </Card>
            ))}
          </div>
        </>
      )}
      <StepFooter slug="health" hint="Resolve the cost-per-foot conflict to finish this step." />
    </>
  );
}
