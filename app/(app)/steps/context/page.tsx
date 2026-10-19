"use client";
import NextLink from "next/link";

import { ModelBanner } from "@/components/ModelBanner";
import { StepFooter } from "@/components/StepFooter";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { KnowledgeExplorer } from "@/components/extract/KnowledgeExplorer";
import { ExtractedInfo } from "@/components/extract/ExtractedInfo";
import { ExtractionKpis } from "@/components/extract/Kpis";
import type { Annotation } from "@/lib/extract/annotate";
import type { Kpis } from "@/lib/extract/kpis";
import { Badge, Button, Card, cx, ErrorNote, PageHeader, Spinner, TRUST_TONE } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useApi } from "@/lib/client/useApi";
import type { LeanCheck } from "@/lib/engine/lean";
import type { Fragment, Link } from "@/lib/engine/types";

interface Ctx {
  fragments: Fragment[]; links: Link[]; leanChecks: Record<string, LeanCheck>; byType: Record<string, number>; bySection: Record<string, number>;
  tokens: { original: number; lean: number; saved: number; documents: number }; loadedDocs: string[]; llm: boolean;
  /** The workspace industry's documents. */
  documents: { id: string; title: string }[];
  /** The context database item each fragment files under (Step 2), or null. */
  filing?: Record<string, { id: string; name: string } | null>;
  /** The ten extraction KPIs. */
  kpis?: Kpis;
  /** Each fragment in the context database's terms, the six areas, and the connected tables. */
  annotations?: Record<string, Annotation>;
  areas?: { family: string; label: string }[];
  tables?: { name: string; mapped: number; columns: number }[];
}

export default function ContextPage() {
  return <Suspense fallback={<Spinner />}><ContextStep /></Suspense>;
}

function ContextStep() {
  const { data, error, loading, reload } = useApi<Ctx>("/api/context");
  // Arriving from a specific fragment (e.g. evidence in Step 2) centres the graph on it.
  const params = useSearchParams();
  const focus = params.get("fragment");
  const [jump, setJump] = useState<{ id: string; n: number } | null>(null);
  const DOCS = (data?.documents ?? []).map((d) => [d.id, d.title] as const);
  // null = every document (the default); a list once the person unticks one.
  const [picked, setDocs] = useState<string[] | null>(null);
  const docs = picked ?? DOCS.map(([d]) => d);
  const [useLLM, setUseLLM] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [vers, setVers] = useState<{ version: number; lean_text: string; reason: string; created_at: string }[] | null>(null);

  const run = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api("/api/context", { method: "POST", json: { docs, useLLM } });
      await reload();
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(false);
    }
  };
  const selected = data?.fragments.find((f) => f.id === sel);
  const openDetail = (id: string) => { void pick(id); setTimeout(() => document.getElementById("fragment-detail")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); };
  const pick = async (id: string) => {
    setSel(id);
    setVers(null);
    const r = await api<{ versions: typeof vers }>(`/api/context?versions=${encodeURIComponent(id)}`);
    setVers(r.versions);
  };

  const extractor = (
    <Card title="Extract fragments from sources">
      <div className="grid gap-1.5 sm:grid-cols-2">
        {DOCS.map(([id, label]) => (
          <label key={id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={docs.includes(id)} onChange={(e) => setDocs(e.target.checked ? [...docs, id] : docs.filter((d) => d !== id))} />
            {label}
          </label>
        ))}
      </div>
      <label className={`mt-3 flex items-center gap-2 text-sm ${data?.llm ? "" : "text-ink-faint"}`}>
        <input type="checkbox" disabled={!data?.llm} checked={useLLM} onChange={(e) => setUseLLM(e.target.checked)} />
        Use Claude for extraction {data?.llm ? "(guided by your intent profile)" : "(needs ANTHROPIC_API_KEY — offline recognisers are used)"}
      </label>
      <ErrorNote error={err} />
      <div className="mt-3"><Button variant="primary" onClick={run} disabled={busy || !docs.length}>{busy ? "Extracting…" : data?.loadedDocs.length ? "Re-extract" : "Extract"}</Button></div>
    </Card>
  );

  return (
    <>
      <PageHeader step={4} title="Tag & extract information" intro="Each document becomes small typed pieces of meaning (fragments), each with a source, owner, trust grade and a shorter same-meaning version." todo="Choose sources and press Extract." />
      <ModelBanner />
      <ErrorNote error={error} />
      {loading && !data ? <Spinner /> : !data?.loadedDocs.length ? (
        <>
          {extractor}
          {!!data?.fragments.length && <p className="mt-3 text-sm text-ink-soft">{data.fragments.length} team definition{data.fragments.length === 1 ? "" : "s"} pinned in Step 1 already live here; extraction adds the rest.</p>}
        </>
      ) : (
        <>
          {data.kpis && <ExtractionKpis k={data.kpis} />}
          {data.annotations && (
            <div className="mt-6">
              <ExtractedInfo fragments={data.fragments} annotations={data.annotations} areas={data.areas ?? []} leanChecks={data.leanChecks} tables={data.tables ?? []}
                focusItem={params.get("item")} focusFragment={focus} initialMode={params.get("view") === "rows" ? "rows" : "chunks"}
                onGraph={(id) => setJump({ id, n: Date.now() })} onVersions={openDetail} />
            </div>
          )}
          <div className="mt-6">
            <KnowledgeExplorer fragments={data.fragments} links={data.links} documents={data.documents} filing={data.filing} initial={focus} jump={jump} onOpen={openDetail} />
          </div>
          <div id="fragment-detail" className="scroll-mt-24" />
          {selected && (
            <Card className="mt-5" title={selected.title} action={<Button variant="ghost" onClick={() => setSel(null)}>Close</Button>}>
              <FragmentDetail f={selected} lc={data.leanChecks[selected.id]} filed={data.filing?.[selected.id]} />
              {vers && vers.length > 0 && (
                <div className="mt-3 text-sm"><div className="font-medium">Version history</div>{vers.map((v) => <div key={v.version} className="text-ink-soft">v{v.version} · {v.reason} · {new Date(v.created_at).toLocaleString()}</div>)}</div>
              )}
            </Card>
          )}
          <div className="mt-6">{extractor}</div>
        </>
      )}
      <StepFooter slug="context" hint="Extract fragments to finish this step." />
    </>
  );
}

function FragmentDetail({ f, lc, compact, onOpen, filed }: { f: Fragment; lc?: LeanCheck; compact?: boolean; onOpen?: () => void; filed?: { id: string; name: string } | null }) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <Badge tone="brand">{f.type}</Badge>
        <Badge tone={TRUST_TONE[f.trust_grade]}>trust {f.trust_grade}</Badge>
        <Badge>conf {f.confidence.toFixed(2)}</Badge>
        <Badge>§ {f.section}</Badge>
        {f.scope && <Badge tone="glow">scope: {f.scope}</Badge>}
        {filed ? <NextLink href={`/steps/model?item=${encodeURIComponent(filed.id)}`} className="rounded-md bg-tint-violet-soft px-1.5 py-0.5 font-semibold text-tint-violet-ink hover:underline">filed under {filed.name}</NextLink> : filed === null && <Badge tone="warn">not in the model yet</Badge>}
        {f.status !== "active" && <Badge tone="warn">{f.status}</Badge>}
        <span className="text-ink-faint">{f.source_id} · {f.owner}{f.valid_from ? ` · from ${f.valid_from}` : ""} · v{f.version}</span>
        {compact && onOpen && <button onClick={onOpen} className="ml-auto text-brand hover:underline">{f.title} →</button>}
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div><div className="mb-1 text-xs font-semibold uppercase text-ink-faint">Original</div><p className={cx("whitespace-pre-wrap text-sm text-ink-soft", compact && "line-clamp-5")}>{f.original_text}</p></div>
        <div>
          <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase text-ink-faint">
            Lean {lc && (lc.accepted ? <Badge tone="ok">kept · −{lc.tokensOriginal - lc.tokensLean} tok</Badge> : <Badge tone="warn">rejected, original kept</Badge>)}
          </div>
          <p className="text-sm">{f.lean_text}</p>
          {lc && !lc.accepted && (lc.missing.length > 0 || lc.added.length > 0) && <p className="mt-1 text-xs text-ink-faint">{lc.missing.length ? `would lose: ${lc.missing.slice(0, 4).join(", ")}` : ""} {lc.added.length ? `adds: ${lc.added.slice(0, 3).join(", ")}` : ""}</p>}
          {!compact && lc && <ul className="mt-2 list-disc pl-4 text-xs text-ink-soft">{lc.questions.map((q) => <li key={q}>{q}</li>)}</ul>}
        </div>
      </div>
    </div>
  );
}
