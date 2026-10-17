"use client";
import Link from "next/link";
import { AskBox } from "@/components/AskBox";
import { EdgeLegend, GlowGraph } from "@/components/GlowGraph";
import { Badge, Card, Empty, PageHeader, Stat } from "@/components/ui";
import { useApp } from "@/lib/client/store";
import { useApi } from "@/lib/client/useApi";
import type { Fragment, Link as L } from "@/lib/engine/types";

const STORE_LABEL = { definitions: "Structured store → definitions table", value_lists: "Structured store → value lists", graph: "Graph walk", text: "Text search" } as const;

export default function RetrievalPage() {
  const { last } = useApp();
  const { data: ctx } = useApi<{ fragments: Fragment[]; links: L[] }>("/api/context");
  const a = last?.answer;
  const glow = new Map((a?.lit ?? []).map((l) => [l.id, l]));
  const nodes = (ctx?.fragments ?? []).filter((f) => f.status === "active").map((f) => ({ id: f.id, label: f.title, group: f.section, glow: glow.get(f.id)?.glow ?? 0, hop: glow.get(f.id)?.hop, front: glow.get(f.id)?.front }));
  const lit = (a?.lit ?? []).filter((l) => l.glow >= 0.3 || l.front);
  return (
    <>
      <PageHeader step={6} title="Query routing & retrieval" intro="Watch the route: the question is classified, sent to a store and section, matched fragments light up, and the glow spreads along links to related fragments, fading with distance. Front-of-mind fragments are always included." />
      <AskBox />
      {ctx && !ctx.fragments.length && <div className="mt-4"><Empty title="No fragments yet">Extract context in <Link className="text-brand underline" href="/steps/context">Step 4</Link> first — without it, only the schema is available.</Empty></div>}
      {a && (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-4">
            <Stat label="Question type" value={a.route.class.replace("_", " ")} hint={a.route.reason} />
            <Stat label="Routed to" value={<span className="text-base">{STORE_LABEL[a.route.store]}</span>} hint={a.route.sections.length ? `sections: ${a.route.sections.join(", ")}` : "no section"} />
            <Stat label="Fragments lit" value={lit.length} hint={`total glow ${a.totalGlow.toFixed(2)}`} />
            <Stat label="Tokens sent" value={a.tokensSent} hint={`vs ${a.tokensEverything.toLocaleString()} to send everything (${a.tokensEverything ? Math.round((1 - a.tokensSent / a.tokensEverything) * 100) : 0}% less)`} />
          </div>
          <Card className="mt-5" title="Glow over the fragment graph" action={<EdgeLegend />}>
            <GlowGraph nodes={nodes} edges={ctx?.links ?? []} height={480} />
          </Card>
          <Card className="mt-5" title="Lit fragments">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-ink-faint"><tr><th className="py-1">Fragment</th><th>Glow</th><th>Hop</th><th>Why</th></tr></thead>
                <tbody>
                  {a.lit.slice(0, 18).map((l) => (
                    <tr key={l.id} className={`border-t border-paper-line ${l.glow < 0.3 && !l.front ? "text-ink-faint" : ""}`}>
                      <td className="py-1.5 pr-3"><div className="font-medium">{l.title}</div><div className="text-xs text-ink-faint">{l.type} · {l.source} · trust {l.trust}{l.scope ? ` · ${l.scope}` : ""}</div></td>
                      <td className="pr-3"><div className="flex items-center gap-2"><div className="h-2 w-20 rounded bg-stone-100"><div className="h-2 rounded bg-glow" style={{ width: `${l.glow * 100}%` }} /></div>{l.glow.toFixed(2)}</div></td>
                      <td className="pr-3">{l.front ? <Badge tone="glow">front</Badge> : l.hop}</td>
                      <td className="text-xs text-ink-soft">{l.reasons.slice(0, 3).join(" · ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-sm"><Link href="/steps/answer" className="text-brand hover:underline">See the answer and checks →</Link></p>
          </Card>
        </>
      )}
    </>
  );
}
