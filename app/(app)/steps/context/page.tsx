"use client";
import NextLink from "next/link";

import { ModelBanner } from "@/components/ModelBanner";
import { StepFooter } from "@/components/StepFooter";
import { useMemo, useState } from "react";
import { EdgeLegend, GlowGraph } from "@/components/GlowGraph";
import { HBar } from "@/components/Charts";
import { Badge, Button, Card, cx, ErrorNote, PageHeader, Spinner, Stat, TRUST_TONE } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useApi } from "@/lib/client/useApi";
import type { LeanCheck } from "@/lib/engine/lean";
import type { Fragment, Link } from "@/lib/engine/types";
import { color as C } from "@/lib/theme";

interface Ctx {
  fragments: Fragment[]; links: Link[]; leanChecks: Record<string, LeanCheck>; byType: Record<string, number>; bySection: Record<string, number>;
  tokens: { original: number; lean: number; saved: number; documents: number }; loadedDocs: string[]; llm: boolean;
  /** The workspace industry's documents. */
  documents: { id: string; title: string }[];
  /** The context database item each fragment files under (Step 2), or null. */
  filing?: Record<string, { id: string; name: string } | null>;
}

/** The fragment list opens with a handful; the rest is one click away (the graph above already shows them all). */
const FIRST_FRAGMENTS = 8;

export default function ContextPage() {
  const { data, error, loading, reload } = useApi<Ctx>("/api/context");
  const DOCS = (data?.documents ?? []).map((d) => [d.id, d.title] as const);
  // null = every document (the default); a list once the person unticks one.
  const [picked, setDocs] = useState<string[] | null>(null);
  const docs = picked ?? DOCS.map(([d]) => d);
  const [useLLM, setUseLLM] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [filter, setFilter] = useState<string>("all");
  const [showAll, setShowAll] = useState(false);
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
  const frags = useMemo(() => (data?.fragments ?? []).filter((f) => filter === "all" || f.type === filter), [data, filter]);
  const selected = data?.fragments.find((f) => f.id === sel);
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
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label="Fragments" value={data.fragments.filter((f) => f.status !== "rejected").length} hint={`${data.links.length} links`} />
            <Stat label="Tokens saved by lean text" value={data.tokens.saved} hint={`${data.tokens.original} → ${data.tokens.lean}`} />
            <Stat label="Source documents" value={`${data.tokens.documents.toLocaleString()} tok`} hint={`${data.loadedDocs.length} loaded`} />
            <Stat label="Lean accepted" value={`${Object.values(data.leanChecks).filter((c) => c.accepted).length}/${data.fragments.length}`} />
          </div>
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <Card title="Fragments by type"><HBar data={Object.entries(data.byType).map(([label, value]) => ({ label, value }))} /></Card>
            <Card title="Fragments per section"><HBar color={C.cyan.deep} data={Object.entries(data.bySection).map(([label, value]) => ({ label, value }))} /></Card>
          </div>
          <Card className="mt-5" title="Link graph" action={<EdgeLegend />}>
            <GlowGraph nodes={data.fragments.filter((f) => f.status !== "rejected").map((f) => ({ id: f.id, label: f.title, group: f.section, status: f.status }))} edges={data.links} onSelect={pick} selected={sel} labels="all" />
          </Card>
          {selected && (
            <Card className="mt-5" title={selected.title} action={<Button variant="ghost" onClick={() => setSel(null)}>Close</Button>}>
              <FragmentDetail f={selected} lc={data.leanChecks[selected.id]} filed={data.filing?.[selected.id]} />
              {vers && vers.length > 0 && (
                <div className="mt-3 text-sm"><div className="font-medium">Version history</div>{vers.map((v) => <div key={v.version} className="text-ink-soft">v{v.version} · {v.reason} · {new Date(v.created_at).toLocaleString()}</div>)}</div>
              )}
            </Card>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {["all", ...Object.keys(data.byType)].map((t) => <Button key={t} variant={filter === t ? "primary" : "secondary"} onClick={() => setFilter(t)}>{t}</Button>)}
          </div>
          <div className="mt-3 grid gap-3 2xl:grid-cols-2">
            {(showAll ? frags : frags.slice(0, FIRST_FRAGMENTS)).map((f) => (
              <Card key={f.id} className={f.status === "rejected" ? "opacity-50" : ""}>
                <FragmentDetail f={f} lc={data.leanChecks[f.id]} filed={data.filing?.[f.id]} compact onOpen={() => pick(f.id)} />
              </Card>
            ))}
          </div>
          {frags.length > FIRST_FRAGMENTS && (
            <Button className="mt-3" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
              {showAll ? "Show fewer fragments" : `Show all ${frags.length} fragments`}
            </Button>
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
