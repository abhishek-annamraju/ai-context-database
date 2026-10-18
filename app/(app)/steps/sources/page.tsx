"use client";
import { StepFooter } from "@/components/StepFooter";
import { useState } from "react";
import { Badge, Card, DataTable, ErrorNote, PageHeader, Progress, Spinner } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useApi } from "@/lib/client/useApi";
import type { Coverage, Source } from "@/lib/engine/sources";
import { Icon } from "@/components/Icon";

const ICON: Record<string, string> = { table: "database", document: "file", wiki: "chat", metrics_yaml: "chart" };
const KindIcon = ({ kind }: { kind: string }) => (
  <span className={kind === "table" ? "text-brand" : "text-cyan-deep"}><Icon name={ICON[kind] ?? "file"} className="h-5 w-5" /></span>
);

interface Preview { source: Source; columns?: string[]; rows?: unknown[][]; text?: string; rowCount?: number }

export default function SourcesPage() {
  const { data, error } = useApi<{ terms: string[]; fromProfile: boolean; perSource: Coverage[]; uncovered: string[] }>("/api/sources");
  const [open, setOpen] = useState<Coverage | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const show = async (c: Coverage) => {
    setOpen(c);
    setPreview(null);
    setPreview(await api<Preview>(`/api/sources?uri=${encodeURIComponent(c.source.uri)}`));
  };
  return (
    <>
      <PageHeader step={2} title="Connect sources & see what's inside" intro="Every source is a card behind an MCP-style connector. Open one to see which of your terms it covers, and which it misses." todo="Open a few source cards and look for gaps." />
      <ErrorNote error={error} />
      {!data ? <Spinner /> : (
        <>
          <p className="mb-3 text-sm text-ink-soft">Checking {data.terms.length} priority terms {data.fromProfile ? "from your intent profile" : "(defaults — save a profile in Step 1 to personalise)"}.</p>
          {data.uncovered.length > 0
            ? <div className="mb-4 rounded-lg border border-bad/30 bg-bad-soft px-3 py-2 text-sm text-bad">Terms no source covers: <strong>{data.uncovered.join(", ")}</strong></div>
            : <div className="mb-4 rounded-lg border border-ok/30 bg-ok-soft px-3 py-2 text-sm text-ok">Every priority term is mentioned by at least one source.</div>}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {data.perSource.map((c) => (
              <button key={c.source.uri} onClick={() => show(c)} className={`rounded-xl border bg-white p-4 text-left transition-colors hover:border-brand ${open?.source.uri === c.source.uri ? "border-brand ring-1 ring-brand" : "border-paper-line"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 font-medium"><KindIcon kind={c.source.kind} /> {c.source.name}</div>
                </div>
                <div className="mt-1 text-xs text-ink-faint">{c.source.kind.replace("_", " ")} · {c.source.owner}</div>
                <div className="mt-1 text-xs text-ok">● connected via MCP</div>
                <div className="mt-3"><Progress value={c.pct} label="coverage" /></div>
              </button>
            ))}
          </div>
          {open && (
            <Card className="mt-6" title={<span className="inline-flex flex-wrap items-center gap-2"><KindIcon kind={open.source.kind} /> {open.source.name} <code className="ml-2 text-xs font-normal text-ink-faint">{open.source.uri}</code></span>}>
              <div className="mb-4 flex flex-wrap gap-1.5" aria-label="Coverage strip">
                {data.terms.map((t) => <Badge key={t} tone={open.covered.includes(t) ? "ok" : "neutral"}>{open.covered.includes(t) ? "✓ " : ""}{t}</Badge>)}
              </div>
              {!preview ? <Spinner /> : preview.rows ? (
                <><p className="mb-2 text-xs text-ink-soft">{preview.rowCount?.toLocaleString()} rows · preview</p><DataTable columns={preview.columns ?? []} rows={preview.rows} /></>
              ) : (
                <pre className="max-h-[480px] overflow-auto whitespace-pre-wrap rounded-lg bg-paper p-4 text-sm leading-relaxed">{preview.text}</pre>
              )}
            </Card>
          )}
        </>
      )}
      <StepFooter slug="sources" />
    </>
  );
}
