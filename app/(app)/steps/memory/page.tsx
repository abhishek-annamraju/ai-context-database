"use client";
import { NeedsContext, StepFooter } from "@/components/StepFooter";
import { useState } from "react";
import { Heatmap, LadderChart, TierQuadrant } from "@/components/Charts";
import { PredictReveal } from "@/components/PredictReveal";
import { Badge, Button, Card, ErrorNote, PageHeader, Spinner, Stat } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useApp } from "@/lib/client/store";
import { useApi } from "@/lib/client/useApi";
import type { LadderResult } from "@/lib/engine/ladder";

interface MemoryView {
  fragments: { id: string; title: string; type: string; section: string; established: number; fresh: number; tier: string; use_count: number; trust: string; source: string }[];
  counts: Record<string, number>; frontOfMindHitRate: number | null; queries: number; lastConsolidated: string | null;
}
const TIERS = [["front_of_mind", "Front of mind", "high established · high fresh — loaded into every prompt"], ["dormant", "Dormant", "high established · low fresh — stored deep, one hit brings it back"], ["on_probation", "On probation", "low established · high fresh — used, flagged as unverified"], ["archived", "Archived", "low · low — candidate for merge or clean-up"]] as const;

export default function MemoryPage() {
  const mem = useApi<MemoryView>("/api/memory");
  const { ladderPrediction } = useApp();
  const lad = useApi<{ ladder: LadderResult | null }>("/api/ladder");
  const [moved, setMoved] = useState<{ id: string; from: string; to: string }[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const consolidate = async () => {
    setBusy("c");
    try { const r = await api<{ moved: typeof moved }>("/api/memory", { method: "POST" }); setMoved(r.moved); await mem.reload(); } catch (e) { setError(e); } finally { setBusy(null); }
  };
  const recompute = async () => {
    setBusy("l");
    try { const r = await api<{ ladder: LadderResult }>("/api/ladder", { method: "POST" }); lad.setData({ ladder: r.ladder }); } catch (e) { setError(e); } finally { setBusy(null); }
  };
  const L = lad.data?.ladder;
  const titles = new Map(mem.data?.fragments.map((f) => [f.id, f.title]));
  return (
    <>
      <PageHeader step={9} title="Memory tiers & proof" intro="Each fragment has two strengths, established and fresh, which place it in one of four tiers. Below: the proof, accuracy as context grows." todo="Run consolidation, then predict what the conflicting memo does to accuracy." />
      <NeedsContext />
      <ErrorNote error={error} />
      <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
        <Card title="Memory view" action={<Button variant="primary" onClick={consolidate} disabled={busy === "c"}>{busy === "c" ? "Consolidating…" : "Run consolidation"}</Button>}>
          {!mem.data ? <Spinner /> : (
            <>
              <TierQuadrant points={mem.data.fragments} />
              <p className="mt-2 text-xs text-ink-faint">{mem.data.lastConsolidated ? `Last consolidated ${new Date(mem.data.lastConsolidated).toLocaleString()}` : "Not consolidated yet"} · {mem.data.queries} questions logged</p>
            </>
          )}
        </Card>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            {TIERS.map(([k, label, hint]) => <Stat key={k} label={label} value={mem.data?.counts[k] ?? "—"} hint={hint} />)}
          </div>
          <Stat label="Front-of-mind hit rate" value={mem.data?.frontOfMindHitRate === null || !mem.data ? "—" : `${Math.round(mem.data.frontOfMindHitRate * 100)}%`} hint="share of recent questions that lit a front-of-mind fragment" />
          {moved && (
            <Card title="Moved in the last consolidation">
              {moved.length ? <ul className="space-y-1 text-sm">{moved.slice(0, 12).map((m) => <li key={m.id}>{titles.get(m.id) ?? m.id}: <Badge>{m.from.replace(/_/g, " ")}</Badge> → <Badge tone="glow">{m.to.replace(/_/g, " ")}</Badge></li>)}</ul> : <p className="text-sm text-ink-soft">Nothing crossed a threshold.</p>}
            </Card>
          )}
        </div>
      </div>

      <Card className="mt-6" title="The ladder: accuracy after each step" action={<Button onClick={recompute} disabled={busy === "l"}>{busy === "l" ? "Running the ladder…" : "Recompute"}</Button>}>
        {lad.loading ? <Spinner /> : L ? (
          <PredictReveal before={L.rungs.find((r) => r.name === (L.dip?.before ?? "+ Finance memo"))?.correct ?? 0} after={L.rungs.find((r) => r.name.includes("conflict)"))?.correct ?? 0} total={L.rungs[0].total} dip={L.dip}>
            <LadderChart rungs={L.rungs} />
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <Stat label="Schema only" value={`${Math.round(L.rungs[0].accuracy * 100)}%`} hint={`${L.rungs[0].correct}/${L.rungs[0].total}`} />
              <Stat label="Conflict dip" value={(() => { const i = L.rungs.findIndex((r) => r.name.includes("conflict)")); return i > 0 ? `${L.rungs[i - 1].correct} → ${L.rungs[i].correct}` : "—"; })()} hint={`${L.dip?.second ?? "Ops memo"} contradicts ${L.dip?.first ?? "Finance memo"}`} />
              <Stat label="Final" value={`${Math.round(L.rungs[L.rungs.length - 1].accuracy * 100)}%`} hint={`${L.rungs[L.rungs.length - 1].correct}/${L.rungs[L.rungs.length - 1].total}`} />
              <Stat label="Unanswerable" value={`${L.rungs[L.rungs.length - 1].abstained_unanswerable} refused`} hint={`${L.rungs[L.rungs.length - 1].guessed_unanswerable} guessed`} />
            </div>
            <p className="mt-3 text-sm text-ink-soft">Tokens per question: {L.tokens.sentAvg} sent vs {L.tokens.everythingAvg.toLocaleString()} to send every document. Lean text: {L.tokens.original} → {L.tokens.lean} tokens across fragments.</p>
          </PredictReveal>
        ) : <p className="text-sm text-ink-soft">No ladder run yet. Press Recompute (about 5–30 seconds).</p>}
      </Card>
      {L && ladderPrediction && (
        <Card className="mt-6" title="Heatmap: which document fixed which question">
          <Heatmap rows={L.heatmap} rungs={L.rungs.map((r) => r.name)} />
          <p className="mt-2 text-xs text-ink-faint">★ violet = the rung that made the question correct; ✓ green = still correct; empty grey = wrong. A ✓ turning empty is a regression (the conflict).</p>
        </Card>
      )}
      <StepFooter slug="memory" hint="Run consolidation to finish this step." />
    </>
  );
}
