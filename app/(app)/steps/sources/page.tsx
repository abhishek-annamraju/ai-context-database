"use client";
import { ModelCoverage } from "@/components/model/StepPanels";
import { ModelBanner } from "@/components/ModelBanner";
import { StepFooter } from "@/components/StepFooter";
import { forwardRef, useEffect, useRef, useState } from "react";
import { Button, DataTable, ErrorNote, PageHeader, Spinner, cx } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useApi } from "@/lib/client/useApi";
import type { ConnectorType, SystemKind } from "@/lib/content";
import type { SystemEntry, SystemView } from "@/lib/engine/systems";
import { tintAt } from "@/lib/tints";
import { Icon } from "@/components/Icon";
import { Markdown } from "@/components/Markdown";

interface Preview {
  source: { uri: string; name: string; kind: string };
  schema?: { name: string; type: string }[];
  latest?: string | null;
  columns?: string[];
  rows?: unknown[][];
  rowCount?: number;
  text?: string;
  note?: string;
  mime?: string;
  markdown?: boolean;
  sheets?: { name: string; columns: string[]; rows: unknown[][]; rowCount: number }[];
  image?: boolean;
  format?: string;
}

const EXT_BADGE: Record<string, string> = {
  pdf: "bg-tint-rose-ink", docx: "bg-tint-indigo-ink", xlsx: "bg-tint-teal-ink", pptx: "bg-tint-amber-ink", png: "bg-tint-violet-ink",
  csv: "bg-tint-teal-solid", md: "bg-ink-soft", json: "bg-tint-cyan-ink", sql: "bg-tint-cyan-ink", las: "bg-tint-amber-solid",
};
const extOf = (name: string) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
const rawUrl = (uri: string, download = false) => `/api/sources/raw?uri=${encodeURIComponent(uri)}${download ? "&download=1" : ""}`;
interface View { terms: string[]; fromProfile: boolean; uncovered: string[]; systems: SystemView[] }

const KIND: Record<SystemKind, { icon: string; tint: number; label: string }> = {
  warehouse: { icon: "database", tint: 3, label: "Data warehouse" },
  app: { icon: "table", tint: 1, label: "Business app" },
  live: { icon: "pulse", tint: 4, label: "Live system" },
  erp: { icon: "wrench", tint: 2, label: "ERP" },
  crm: { icon: "users", tint: 5, label: "CRM" },
  drive: { icon: "folder", tint: 0, label: "File storage" },
  wiki: { icon: "book", tint: 2, label: "Wiki" },
  chat: { icon: "chat", tint: 1, label: "Chat" },
  repo: { icon: "code", tint: 0, label: "Code repository" },
  object_store: { icon: "cloud", tint: 4, label: "Object storage" },
  upload: { icon: "upload", tint: 3, label: "Local files" },
};
const CONNECTOR: Record<ConnectorType, { tag: string; cls: string }> = {
  mcp: { tag: "MCP", cls: "bg-tint-indigo-ink text-white" },
  jdbc: { tag: "JDBC", cls: "bg-tint-teal-ink text-white" },
  api: { tag: "API", cls: "bg-tint-cyan-ink text-white" },
  opcua: { tag: "OPC UA", cls: "bg-tint-amber-ink text-white" },
  webhook: { tag: "Webhook", cls: "bg-tint-rose-ink text-white" },
  oauth: { tag: "OAuth", cls: "bg-tint-violet-ink text-white" },
  iam: { tag: "IAM role", cls: "bg-tint-amber-ink text-white" },
  git: { tag: "Git", cls: "bg-ink text-white" },
  upload: { tag: "Upload", cls: "bg-ink-soft text-white" },
};
const GROUPS: { title: string; kinds: SystemKind[] }[] = [
  { title: "Databases & business systems", kinds: ["warehouse", "app", "live", "erp", "crm"] },
  { title: "Documents & team knowledge", kinds: ["drive", "wiki", "chat", "repo"] },
  { title: "Storage & your files", kinds: ["object_store", "upload"] },
];

function Status({ s }: { s: SystemView }) {
  const live = s.status === "streaming";
  return (
    <span className={cx("inline-flex items-center gap-1.5 text-xs font-medium", live ? "text-tint-amber-ink" : "text-ok")}>
      <span className="relative flex h-2 w-2" aria-hidden>
        {live && <span className="absolute inline-flex h-full w-full rounded-full bg-tint-amber-solid opacity-60 motion-safe:animate-ping" />}
        <span className={cx("relative inline-flex h-2 w-2 rounded-full", live ? "bg-tint-amber-solid" : "bg-ok")} />
      </span>
      {live ? "Streaming live" : s.kind === "upload" ? "Ready" : "Connected"}
    </span>
  );
}

export default function SourcesPage() {
  const { data, error, reload } = useApi<View>("/api/sources");
  const [openId, setOpenId] = useState<string | null>(null);
  const system = data?.systems.find((s) => s.id === openId) ?? null;
  const panel = useRef<HTMLElement>(null);

  const open = (id: string) => {
    setOpenId(id);
    requestAnimationFrame(() => {
      panel.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      panel.current?.focus({ preventScroll: true });
    });
  };

  return (
    <>
      <PageHeader step={3} title="Connect sources & see what's inside" intro="Your data lives in many systems: databases, business apps, live control systems, drives, chat and files. Each card is one system and how it's connected. Open one to browse its tables and files." todo="Open a few systems and look at what's inside." />
      <ModelBanner />
      <ModelCoverage />
      <ErrorNote error={error} />
      {!data ? <Spinner /> : (
        <>
          {data.uncovered.length > 0 && (
            <p className="mb-5 rounded-xl border border-warn/30 bg-warn-soft px-4 py-2.5 text-sm text-ink">
              Of {data.terms.length} priority terms {data.fromProfile ? "from your profile" : ""}, none of these systems mention <strong>{data.uncovered.join(", ")}</strong>. That&apos;s a gap to fill before answers can rely on it.
            </p>
          )}
          {GROUPS.map((g) => {
            const systems = data.systems.filter((s) => g.kinds.includes(s.kind));
            if (!systems.length) return null;
            return (
              <section key={g.title} aria-labelledby={`g-${g.kinds[0]}`} className="mb-6">
                <h2 id={`g-${g.kinds[0]}`} className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-soft">{g.title}</h2>
                <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  {systems.map((s) => {
                    const k = KIND[s.kind];
                    const t = tintAt(k.tint);
                    const c = CONNECTOR[s.connector.type];
                    const on = s.id === openId;
                    return (
                      <li key={s.id}>
                        <button onClick={() => open(s.id)} aria-expanded={on} aria-controls="system-panel"
                          className={cx("flex h-full w-full flex-col rounded-2xl border-2 p-4 text-left shadow-card transition-colors", t.card, on ? cx(t.selected, "ring-4", t.ring) : "hover:border-ink/25")}>
                          <span className="flex items-start gap-3">
                            <span className={cx("grid h-12 w-12 shrink-0 place-items-center rounded-xl shadow-sm", t.tile)}><Icon name={k.icon} className="h-6 w-6" /></span>
                            <span className="min-w-0 flex-1">
                              <span className="block font-semibold leading-snug text-ink">{s.name}</span>
                              <span className={cx("block text-xs font-medium", t.ink)}>{s.vendor} · {k.label}</span>
                            </span>
                          </span>
                          <span className="mt-3 flex flex-wrap items-center gap-2">
                            <span className={cx("rounded-md px-1.5 py-0.5 text-[11px] font-semibold", c.cls)}>{c.tag}</span>
                            <span className="text-xs text-ink">{s.connector.label}</span>
                          </span>
                          <span className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
                            <span className="text-sm text-ink">{s.summary}</span>
                            <Status s={s} />
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          {system && <SystemPanel key={system.id} ref={panel} system={system} onChanged={reload} />}
        </>
      )}
      <StepFooter slug="sources" />
    </>
  );
}

// ------------------------------------------------------------------ one system, opened

const SystemPanel = forwardRef<HTMLElement, { system: SystemView; onChanged: () => void }>(function SystemPanel({ system, onChanged }, ref) {
  const k = KIND[system.kind];
  const t = tintAt(k.tint);
  const [sel, setSel] = useState<SystemEntry | null>(system.entries[0] ?? null);
  const [filter, setFilter] = useState("");
  const shown = system.entries.filter((e) => `${e.name} ${e.path ?? ""}`.toLowerCase().includes(filter.toLowerCase()));

  return (
    <section ref={ref} id="system-panel" tabIndex={-1} aria-labelledby="system-title" className="scroll-mt-24 rounded-2xl border border-paper-line bg-white shadow-lift outline-none">
      <header className={cx("flex flex-wrap items-center gap-3 rounded-t-2xl border-b px-5 py-4", t.card)}>
        <span className={cx("grid h-11 w-11 place-items-center rounded-xl", t.tile)}><Icon name={k.icon} className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1">
          <h2 id="system-title" className="font-serif text-xl font-semibold text-ink">{system.name}</h2>
          <p className="text-sm text-ink">{system.vendor} · connected with {system.connector.label} · {system.sync ?? "on demand"} · owned by {system.owner}</p>
        </div>
        <Status s={system} />
      </header>
      <div className="grid gap-0 lg:grid-cols-[minmax(260px,340px)_1fr]">
        <div className="border-b border-paper-line p-3 lg:border-b-0 lg:border-r">
          {system.kind === "upload" && <Uploader onUploaded={onChanged} />}
          <p className="mb-2 px-1 text-xs font-medium text-ink-soft">{filter ? `${shown.length} of ${system.entries.length}` : system.entries.length} items</p>
          {system.entries.length > 6 && (
            <input aria-label={`Filter ${system.name}`} value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter…" className="mb-2 min-h-[40px] w-full rounded-lg border border-paper-edge px-3 text-sm" />
          )}
          {system.entries.length === 0 ? (
            <p className="p-3 text-sm text-ink-soft">{system.kind === "upload" ? "Nothing uploaded yet. Add a CSV, a spreadsheet export or a document." : "This system is empty."}</p>
          ) : (
            <ul aria-label={`Contents of ${system.name}`} className="max-h-[600px] space-y-1 overflow-y-auto pr-1">
              {shown.map((e) => (
                <li key={e.uri}>
                  <button onClick={() => setSel(e)} aria-current={sel?.uri === e.uri ? "true" : undefined}
                    className={cx("flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left", sel?.uri === e.uri ? "bg-brand-soft ring-1 ring-brand" : "hover:bg-paper")}>
                    {e.kind === "table" ? <Icon name="table" className={cx("mt-0.5 h-4 w-4 shrink-0", t.ink)} /> : (
                      <span aria-hidden className={cx("mt-0.5 w-10 shrink-0 rounded px-1 py-0.5 text-center text-[9px] font-bold uppercase text-white", EXT_BADGE[extOf(e.path ?? e.name) || extOf(e.name)] ?? "bg-ink-faint")}>{(extOf(e.path ?? e.name) || extOf(e.name)).slice(0, 4) || "file"}</span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{e.name}</span>
                      {e.path && e.path !== e.name && <span className="block truncate text-xs text-ink-soft">{e.path}</span>}
                      <span className="block text-xs text-ink-soft">{meta(e)}</span>
                    </span>
                    {e.uri.startsWith("upload://") && <span className="rounded bg-ok-soft px-1.5 py-0.5 text-[10px] font-semibold uppercase text-ok">yours</span>}
                    {e.live && <span className="rounded bg-tint-amber-soft px-1.5 py-0.5 text-[10px] font-semibold uppercase text-tint-amber-ink">live</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="min-w-0 p-4">
          {sel ? <EntryPreview key={sel.uri} entry={sel} canDelete={sel.uri.startsWith("upload://")} onDeleted={() => (setSel(null), onChanged())} /> : <p className="text-sm text-ink-soft">Pick something on the left to look inside.</p>}
        </div>
      </div>
    </section>
  );
});

function meta(e: SystemEntry): string {
  const shape = e.rows !== undefined ? `${e.rows.toLocaleString("en-US")} rows${e.columns ? ` × ${e.columns} columns` : ""}` : null;
  return [e.size, shape, e.modified && `updated ${e.modified}`].filter(Boolean).join(" · ");
}

function EntryPreview({ entry, canDelete, onDeleted }: { entry: SystemEntry; canDelete: boolean; onDeleted: () => void }) {
  const [p, setP] = useState<Preview | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = () => {
    setError(null);
    api<Preview>(`/api/sources?uri=${encodeURIComponent(entry.uri)}`).then(setP, setError);
  };
  useEffect(load, [entry.uri]); // eslint-disable-line react-hooks/exhaustive-deps
  const remove = async () => {
    await api(`/api/sources?id=${entry.uri.slice(9)}`, { method: "DELETE" });
    onDeleted();
  };
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="min-w-0 flex-1 truncate font-semibold text-ink">{entry.name}</h3>
        {entry.live && <Button variant="secondary" onClick={load}><Icon name="refresh" className="h-4 w-4" />Refresh</Button>}
        {entry.kind !== "table" && !entry.uri.startsWith("s3://") && (
          <a href={rawUrl(entry.uri, true)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-brand/25 bg-white px-3.5 text-sm font-medium text-ink hover:bg-brand-soft"><Icon name="download" className="h-4 w-4" />Download</a>
        )}
        {canDelete && <Button variant="danger" onClick={remove}><Icon name="trash" className="h-4 w-4" />Remove</Button>}
      </div>
      <code className="mb-1 block break-all text-xs text-ink-soft">{entry.uri}</code>
      {p?.format && <p className="mb-3 text-sm font-medium text-ink">{p.format}</p>}
      <ErrorNote error={error} />
      {!p && !error ? <Spinner /> : p && (
        p.rows ? (
          <>
            <p className="mb-2 text-sm text-ink">
              {p.rowCount?.toLocaleString("en-US")} rows · {p.columns?.length} columns · {p.latest ? `newest first by ${p.latest}` : `first ${Math.min(p.rows.length, 25)} rows`}
            </p>
            {p.schema && (
              <ul aria-label="Columns" className="mb-3 flex flex-wrap gap-1.5">
                {p.schema.map((c) => <li key={c.name} className="rounded-md border border-paper-line bg-paper px-2 py-0.5 text-xs"><span className="font-medium text-ink">{c.name}</span> <span className="text-ink-soft">{c.type}</span></li>)}
              </ul>
            )}
            <DataTable columns={p.columns ?? []} rows={p.rows} max={25} />
          </>
        ) : p.sheets ? (
          <Workbook sheets={p.sheets} />
        ) : p.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={rawUrl(entry.uri)} alt={`${entry.name} (chart)`} className="max-h-[560px] w-full rounded-lg border border-paper-line object-contain" />
        ) : p.text !== undefined && (p.markdown || /\.(md|markdown)$/i.test(entry.uri)) ? (
          <div className="max-h-[600px] overflow-auto rounded-lg border border-paper-line p-4"><Markdown text={p.text} /></div>
        ) : p.text !== undefined ? (
          <pre className="max-h-[520px] overflow-auto whitespace-pre-wrap rounded-lg bg-paper p-4 text-sm leading-relaxed text-ink">{p.text}</pre>
        ) : (
          <p className="rounded-lg bg-paper p-4 text-sm text-ink">{p.note}</p>
        )
      )}
    </div>
  );
}

function Workbook({ sheets }: { sheets: NonNullable<Preview["sheets"]> }) {
  const [i, setI] = useState(0);
  const sh = sheets[i];
  return (
    <div>
      <div role="tablist" aria-label="Sheets" className="mb-3 flex flex-wrap gap-1.5">
        {sheets.map((x, j) => (
          <button key={x.name + j} role="tab" aria-selected={i === j} onClick={() => setI(j)} className={cx("min-h-[36px] rounded-lg border px-3 text-sm", i === j ? "border-tint-teal-solid bg-tint-teal-soft font-semibold text-tint-teal-ink" : "border-paper-line bg-white text-ink hover:bg-paper")}>{x.name}</button>
        ))}
      </div>
      {sh && <><p className="mb-2 text-sm text-ink">{sh.rowCount.toLocaleString("en-US")} rows · {sh.columns.length} columns</p><DataTable columns={sh.columns} rows={sh.rows} max={25} /></>}
    </div>
  );
}

function Uploader({ onUploaded }: { onUploaded: () => void }) {
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const input = useRef<HTMLInputElement>(null);
  const send = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    try {
      for (const f of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", f);
        await api("/api/sources", { method: "POST", body: fd });
      }
      onUploaded();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div className="mb-3">
      <label
        onDragOver={(e) => (e.preventDefault(), setDrag(true))}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => (e.preventDefault(), setDrag(false), send(e.dataTransfer.files))}
        className={cx("flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed px-3 py-5 text-center text-sm", drag ? "border-brand bg-brand-soft" : "border-paper-edge bg-paper hover:border-brand/50")}>
        <Icon name="upload" className="h-6 w-6 text-brand" />
        <span className="font-medium text-ink">{busy ? "Uploading…" : "Drop files here or choose files"}</span>
        <span className="text-xs text-ink-soft">PDF, Word, Excel, PowerPoint, images, CSV and text files open here. Up to 2 MB each.</span>
        <input ref={input} type="file" multiple className="sr-only" onChange={(e) => send(e.target.files)} aria-label="Upload files" />
      </label>
      <ErrorNote error={error} />
    </div>
  );
}
