"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { LadderChart } from "@/components/Charts";
import { Badge, Card, PageHeader, Progress, Spinner, Stat } from "@/components/ui";
import { useApp } from "@/lib/client/store";
import { useApi } from "@/lib/client/useApi";
import { journey } from "@/lib/journey";
import { STEPS } from "@/lib/steps";

interface Overview {
  profile: { readiness: number; personas: number; questions: number; pinned: number; closing: string } | null;
  fragments: number; pending: number; frontOfMind: number; loadedDocs: number; resolved: number; corrections: number; consolidated: boolean; modelApproved?: boolean; modelVersion?: number | null; launched?: boolean;
  queries: number; up: number; down: number;
  domain?: string; company?: string; hook?: string;
  ladder: { first: { accuracy: number }; last: { accuracy: number }; rungs: { name: string; accuracy: number; correct: number; total: number }[] } | null;
}

export default function OverviewPage() {
  const { data } = useApi<Overview>("/api/overview");
  const { visited, ladderPrediction } = useApp();
  const j = journey(data, visited);
  const router = useRouter();
  const { hydrated } = useApp();
  // First visit: start with the discovery journey itself, not a dashboard.
  useEffect(() => {
    if (data && hydrated && j.done === 0 && !visited.includes("intent") && !data.fragments) router.replace("/steps/intent");
  }, [data, hydrated]); // eslint-disable-line react-hooks/exhaustive-deps
  const status = (slug: string): [string, "ok" | "neutral" | "warn"] => {
    if (!data) return ["…", "neutral"];
    switch (slug) {
      case "intent": return data.profile ? [`${Math.round(data.profile.readiness * 100)}% ready`, "ok"] : ["Not started", "neutral"];
      case "context": return data.fragments ? [`${data.fragments} fragments`, "ok"] : ["Not extracted", "neutral"];
      case "messiness": return data.pending ? [`${data.pending} to review`, "warn"] : data.fragments ? ["Check readiness", "neutral"] : ["After Step 4", "neutral"];
      case "model": return data.modelApproved ? [`Approved v${data.modelVersion}`, "ok"] : data.profile ? ["Draft to review", "warn"] : ["After Step 1", "neutral"];
      case "ask": return data.queries ? [`${data.queries} questions`, "ok"] : ["Ask something", "neutral"];
      case "learn": return data.frontOfMind ? [`${data.frontOfMind} front of mind`, "ok"] : data.corrections ? [`${data.corrections} corrections`, "ok"] : [`${data.up + data.down} ratings`, "neutral"];
      case "launch": return data.launched ? ["Ready to launch", "ok"] : ["Final check", "neutral"];
      default: return ["Ready", "neutral"];
    }
  };
  return (
    <>
      <PageHeader why="overview" title="A memory for what business data means" intro={<>AI analytics rarely fails at SQL. It fails at meaning: {data?.hook ?? "that downtime counts only unplanned breakdowns, that the report day starts at 06:00, that rig R-07's March reports are duplicated"}. This workspace captures that meaning for <strong>{data?.company ?? "Ridgeline Energy"}</strong> (synthetic data) and keeps it current. Change industry in Step 1.</>}>
        <Link href="/demo" className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-brand px-4 text-sm font-semibold text-white shadow-lift hover:bg-brand-deep"><span aria-hidden>▶</span> Watch the walkthrough</Link>
        <Link href="/revenue-gtm-demo" className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-brand/30 bg-white px-4 text-sm font-semibold text-ink hover:bg-brand-soft"><span aria-hidden>📊</span> Revenue demo</Link>
      </PageHeader>
      {data && (
        <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-paper-line bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
          {j.next ? (
            <>
              <div>
                <div className="text-xs font-semibold uppercase tracking-widest text-glow">{j.done === 0 ? "Start here" : `${j.done} of ${j.total} steps done`}</div>
                <div className="mt-1 font-serif text-xl">Step {j.next.n}: {j.next.title}</div>
              </div>
              <Link href={`/steps/${j.next.slug}`} className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-brand px-5 py-2 font-medium text-white hover:bg-brand-deep">
                {j.done === 0 ? "Begin" : "Continue"} →
              </Link>
            </>
          ) : (
            <div role="status">
              <div className="text-xs font-semibold uppercase tracking-widest text-ok">Journey complete ✓</div>
              <div className="mt-1 font-serif text-xl">All {STEPS.length} steps done. Your context database knows what the data means.</div>
            </div>
          )}
        </div>
      )}
      {!data ? <Spinner /> : (
        <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
          <Stat label="Schema-only accuracy" value={data.ladder ? `${Math.round(data.ladder.first.accuracy * 100)}%` : "—"} hint="eval set, execution-based" />
          <Stat label="With full context" value={data.ladder ? `${Math.round(data.ladder.last.accuracy * 100)}%` : "—"} hint="after documents + feedback" />
          <Stat label="Your fragments" value={data.fragments} hint={`${data.loadedDocs} sources loaded`} />
          <Stat label="Questions asked" value={data.queries} hint={`${data.up} rated right · ${data.down} wrong`} />
        </div>
      )}
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card title={`The ${STEPS.length} steps`}>
          <ol className="space-y-1">
            {STEPS.map((s) => {
              const [label, tone] = status(s.slug);
              return (
                <li key={s.slug}>
                  <Link href={`/steps/${s.slug}`} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-paper">
                    <span className="flex items-center gap-3">
                      <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-brand">{s.n}</span>
                      <span className="text-sm">{s.title}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      {j.steps.find((x) => x.slug === s.slug)?.done && <Badge tone="ok">✓ done</Badge>}
                      <Badge tone={tone}>{label}</Badge>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
          {data?.profile && <div className="mt-4"><Progress value={data.profile.readiness} label="Intent readiness" tone="glow" /><p className="mt-2 text-sm italic text-ink-soft">{data.profile.closing}</p></div>}
        </Card>
        <Card title="The proof: accuracy as documents are added" action={<Link href="/steps/learn?tab=memory" className="text-sm text-brand hover:underline">Details →</Link>}>
          {!data?.ladder ? <p className="text-sm text-ink-soft">No ladder run yet. Open Step 7 to compute it.</p>
            : ladderPrediction ? <LadderChart rungs={data.ladder.rungs} />
            : <p className="text-sm text-ink-soft">From {Math.round(data.ladder.first.accuracy * 100)}% with the schema alone to {Math.round(data.ladder.last.accuracy * 100)}% with full context, with one surprise on the way. <Link href="/steps/learn?tab=memory" className="font-medium text-brand underline">Predict it in Step 7</Link> before you see the chart.</p>}
        </Card>
      </div>
    </>
  );
}
