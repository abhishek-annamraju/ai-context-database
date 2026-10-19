"use client";
/**
 * What was extracted, in the context database's own terms. Document chunks: the meaning
 * extracted from each passage first, then where it sits in the six context database areas
 * and what it mentions; the source passage, lean text and metadata on demand. Database rows:
 * each row as it is, with what the context database says about its columns and values.
 */
import NextLink from "next/link";
import { useEffect, useState } from "react";
import { Badge, Button, cx, ErrorNote, Spinner, TRUST_TONE } from "@/components/ui";
import { api } from "@/lib/client/api";
import type { LeanCheck } from "@/lib/engine/lean";
import type { Fragment } from "@/lib/engine/types";
import type { Annotation, Ref, RowView } from "@/lib/extract/annotate";
import { familyOf } from "@/lib/model/types";
import { tintAt } from "@/lib/tints";

const itemHref = (id: string) => `/steps/model?item=${encodeURIComponent(id)}`;
const TYPE_LABEL: Record<string, string> = { definition: "definition", rule: "rule", exception: "exception", mapping: "mapping", value_set: "allowed values", tribal_fact: "fact", learned_rule: "learned rule" };

function AreaChip({ r, note }: { r: Ref; note?: string }) {
  const t = tintAt(familyOf(r.family).tint);
  return <NextLink href={itemHref(r.id)} title={`${familyOf(r.family).singular}${note ? ` · ${note}` : ""}`} className={cx("inline-flex max-w-full items-center gap-1 truncate rounded-full border px-2 py-0.5 text-xs font-medium hover:shadow-sm", t.card, t.ink)}><span aria-hidden className={cx("h-1.5 w-1.5 shrink-0 rounded-full", t.tile)} /><span className="truncate">{r.name}</span></NextLink>;
}

export function ExtractedInfo({ fragments, annotations, areas, leanChecks, tables, focusItem, focusFragment, initialMode = "chunks", onGraph, onVersions }: {
  fragments: Fragment[]; annotations: Record<string, Annotation>; areas: { family: string; label: string }[]; leanChecks: Record<string, LeanCheck>;
  tables: { name: string; mapped: number; columns: number }[]; focusItem?: string | null; focusFragment?: string | null; initialMode?: "chunks" | "rows";
  onGraph: (id: string) => void; onVersions: (id: string) => void;
}) {
  const [mode, setMode] = useState<"chunks" | "rows">(initialMode);
  return (
    <section aria-labelledby="xi-h" className="rounded-2xl border border-paper-line bg-white shadow-card">
      <header className="flex flex-wrap items-center gap-2 border-b border-paper-line px-4 py-3">
        <div className="mr-auto min-w-0">
          <h2 id="xi-h" className="font-serif text-xl font-semibold text-ink">Extracted information</h2>
          <p className="text-sm text-ink-soft">Each piece, placed in the context database&apos;s six areas. Refine the knowledge itself in Step 2.</p>
        </div>
        <div role="group" aria-label="Source type" className="inline-flex rounded-lg border border-paper-edge p-0.5">
          {([["chunks", "Document chunks"], ["rows", "Database rows"]] as const).map(([m, l]) => <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m} className={cx("min-h-[34px] rounded-md px-3 text-sm font-medium", mode === m ? "bg-brand text-white" : "text-ink hover:bg-paper")}>{l}</button>)}
        </div>
      </header>
      {mode === "chunks"
        ? <Chunks fragments={fragments} annotations={annotations} areas={areas} leanChecks={leanChecks} focusItem={focusItem} focusFragment={focusFragment} onGraph={onGraph} onVersions={onVersions} />
        : <Rows tables={tables} />}
    </section>
  );
}

function Chunks({ fragments, annotations, areas, leanChecks, focusItem, focusFragment, onGraph, onVersions }: {
  fragments: Fragment[]; annotations: Record<string, Annotation>; areas: { family: string; label: string }[]; leanChecks: Record<string, LeanCheck>;
  focusItem?: string | null; focusFragment?: string | null; onGraph: (id: string) => void; onVersions: (id: string) => void;
}) {
  const [area, setArea] = useState<string>("all");
  const [type, setType] = useState("all");
  const [q, setQ] = useState("");
  const [item, setItem] = useState<string | null>(focusItem ?? null);
  const [shown, setShown] = useState(10);
  const list = fragments;
  const count = (a: string) => list.filter((f) => (a === "none" ? !annotations[f.id]?.areas.length : annotations[f.id]?.areas.includes(a))).length;
  const rows = list.filter((f) => {
    const a = annotations[f.id];
    if (item && a?.item?.id !== item) return false;
    if (area === "none" ? a?.areas.length : area !== "all" && !a?.areas.includes(area)) return false;
    if (type !== "all" && f.type !== type) return false;
    return !q.trim() || `${f.title} ${f.lean_text} ${f.original_text}`.toLowerCase().includes(q.toLowerCase());
  });
  useEffect(() => setShown(10), [area, type, q, item]);
  useEffect(() => {
    if (!focusFragment) return;
    const i = rows.findIndex((f) => f.id === focusFragment);
    if (i >= shown) setShown(i + 1);
    setTimeout(() => document.getElementById(`chunk-${focusFragment}`)?.scrollIntoView({ block: "center" }), 80);
  }, [focusFragment]); // eslint-disable-line react-hooks/exhaustive-deps
  const itemName = item ? Object.values(annotations).find((a) => a.item?.id === item)?.item?.name ?? item : null;

  return (
    <div className="space-y-3 p-4">
      <div role="tablist" aria-label="Context database areas" className="flex gap-1.5 overflow-x-auto pb-1">
        {[{ family: "all", label: "All" }, ...areas, { family: "none", label: "Not linked yet" }].map((a) => {
          const n = a.family === "all" ? list.length : count(a.family);
          const t = a.family === "all" || a.family === "none" ? null : tintAt(familyOf(a.family).tint);
          return (
            <button key={a.family} role="tab" aria-selected={area === a.family} onClick={() => setArea(a.family)} disabled={!n && a.family !== "all"}
              className={cx("shrink-0 rounded-full border px-3 py-1 text-sm font-medium disabled:opacity-40", area === a.family ? (t ? cx(t.selected, t.ink) : "border-brand bg-brand text-white") : "border-paper-line bg-white text-ink hover:bg-paper")}>
              {a.label} <span className="tabular-nums opacity-80">{n}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="xi-q">Search extracted information</label>
        <input id="xi-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search extracted information…" className="min-h-[36px] min-w-0 flex-1 rounded-lg border border-paper-edge px-3 text-sm sm:max-w-sm" />
        <label className="sr-only" htmlFor="xi-type">Knowledge type</label>
        <select id="xi-type" value={type} onChange={(e) => setType(e.target.value)} className="min-h-[36px] rounded-lg border border-paper-edge bg-white px-2 text-sm text-ink">
          <option value="all">All knowledge types</option>
          {[...new Set(list.map((f) => f.type))].map((t) => <option key={t} value={t}>{TYPE_LABEL[t] ?? t}</option>)}
        </select>
        <span className="text-sm text-ink-soft" aria-live="polite">{rows.length} {rows.length === 1 ? "piece" : "pieces"}</span>
      </div>
      {itemName && <p className="flex flex-wrap items-center gap-2 rounded-lg bg-brand-soft px-3 py-2 text-sm text-ink">Showing what supports <strong>{itemName}</strong> in the context database. <button onClick={() => setItem(null)} className="font-medium text-brand-deep underline">Show everything</button></p>}
      {!rows.length ? <p className="rounded-xl border border-dashed border-paper-edge bg-paper px-4 py-4 text-sm text-ink-soft">Nothing matches these filters.</p> : (
        <ul className="grid gap-2.5 xl:grid-cols-2">
          {rows.slice(0, shown).map((f) => <Chunk key={f.id} f={f} a={annotations[f.id]} lc={leanChecks[f.id]} focused={f.id === focusFragment} onGraph={onGraph} onVersions={onVersions} />)}
        </ul>
      )}
      {rows.length > shown && <Button variant="secondary" onClick={() => setShown((n) => n + 20)}>Show {Math.min(20, rows.length - shown)} more of {rows.length - shown}</Button>}
    </div>
  );
}

function Chunk({ f, a, lc, focused, onGraph, onVersions }: { f: Fragment; a?: Annotation; lc?: LeanCheck; focused: boolean; onGraph: (id: string) => void; onVersions: (id: string) => void }) {
  const [open, setOpen] = useState(focused);
  const linked = [...(a?.related ?? [])];
  return (
    <li id={`chunk-${f.id}`} className={cx("scroll-mt-24 rounded-xl border bg-white p-3.5", focused ? "border-brand ring-2 ring-brand/30" : "border-paper-line", f.status === "rejected" && "opacity-60")}>
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <Badge tone="brand">{TYPE_LABEL[f.type] ?? f.type}</Badge>
        {f.status !== "active" && <Badge tone="warn">{f.status === "pending" ? "pending review" : f.status}</Badge>}
        <span className="ml-auto truncate text-ink-soft">{a?.location?.title ?? f.source_id}{a?.location && a.location.lines[0] ? ` · lines ${a.location.lines[0]}${a.location.lines[1] !== a.location.lines[0] ? `–${a.location.lines[1]}` : ""}` : ""}</span>
      </div>
      <h3 className="mt-1.5 font-semibold leading-snug text-ink">{f.title}</h3>
      <p className="mt-0.5 text-sm text-ink">{f.lean_text}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {a?.item ? <AreaChip r={a.item} note="filed under" /> : <span className="rounded-full bg-paper px-2 py-0.5 text-xs text-ink-soft">Not linked to the context database yet</span>}
        {a?.docClass && <AreaChip r={a.docClass} note="source document class" />}
        {linked.slice(0, 3).map((r) => <AreaChip key={r.id} r={r} note={r.via.replace(/_/g, " ")} />)}
        {linked.length > 3 && <span className="text-xs text-ink-soft">+{linked.length - 3}</span>}
      </div>
      {(a?.mentions.entities.length || a?.mentions.fields.length) ? (
        <p className="mt-1.5 flex flex-wrap items-center gap-1 text-xs text-ink-soft">
          <span>Mentions</span>
          {a!.mentions.entities.slice(0, 4).map((e) => <NextLink key={e.value} href={itemHref(e.entity.id)} title={e.entity.name} className="rounded bg-tint-teal-soft px-1.5 py-0.5 font-mono text-tint-teal-ink hover:underline">{e.value}</NextLink>)}
          {a!.mentions.fields.slice(0, 4).map((c) => c.field ? <NextLink key={c.column} href={itemHref(c.field.id)} title={c.field.name} className="rounded bg-tint-violet-soft px-1.5 py-0.5 font-mono text-tint-violet-ink hover:underline">{c.column}</NextLink> : <span key={c.column} className="rounded bg-paper px-1.5 py-0.5 font-mono" title="Column not mapped to the context database">{c.column}</span>)}
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="font-medium text-brand-deep hover:underline">{open ? "Hide source & technical details" : "Source & technical details"}</button>
        <button onClick={() => onGraph(f.id)} className="font-medium text-brand-deep hover:underline">Show in knowledge graph</button>
        <span className="ml-auto flex items-center gap-1"><Badge tone={TRUST_TONE[f.trust_grade]}>trust {f.trust_grade}</Badge><span className="text-ink-soft">conf {f.confidence.toFixed(2)}</span></span>
      </div>
      {open && (
        <div className="mt-3 space-y-3 border-t border-paper-line pt-3 animate-stage-in">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Source passage <span className="font-normal normal-case">(as written in {a?.location?.title ?? f.source_id})</span></div>
            <blockquote className="mt-1 max-h-52 overflow-y-auto whitespace-pre-wrap rounded-lg border-l-4 border-tint-indigo-line bg-paper p-2.5 text-sm text-ink">{f.original_text}</blockquote>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">Compressed for the AI (lean text) {lc && (lc.accepted ? <Badge tone="ok">used · −{lc.tokensOriginal - lc.tokensLean} tokens</Badge> : <Badge tone="warn">not used, the original is sent</Badge>)}</div>
            <p className="mt-1 text-sm text-ink">{f.lean_text}</p>
            {lc && !lc.accepted && (lc.missing.length > 0 || lc.added.length > 0) && <p className="mt-1 text-xs text-ink-soft">{lc.missing.length ? `would lose: ${lc.missing.slice(0, 4).join(", ")}` : ""} {lc.added.length ? `adds: ${lc.added.slice(0, 3).join(", ")}` : ""}</p>}
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-3">
            {([["Owner", f.owner], ["Section", f.section], ["Scope", f.scope ?? "—"], ["Valid from", f.valid_from ?? "—"], ["Version", `v${f.version}`], ["Status", f.status]] as const).map(([k, v]) => <div key={k}><dt className="text-ink-soft">{k}</dt><dd className="text-ink">{v}</dd></div>)}
          </dl>
          <button onClick={() => onVersions(f.id)} className="text-xs font-medium text-brand-deep hover:underline">Version history →</button>
        </div>
      )}
    </li>
  );
}

function Rows({ tables }: { tables: { name: string; mapped: number; columns: number }[] }) {
  const [table, setTable] = useState<string | null>(() => (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("table") : null) ?? tables[0]?.name ?? null);
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<RowView | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    if (!table) return;
    let live = true;
    setData(null), setError(null);
    api<RowView>(`/api/context?rows=${encodeURIComponent(table)}&offset=${offset}`).then((d) => live && setData(d), (e) => live && setError(e));
    return () => { live = false; };
  }, [table, offset]);
  if (!tables.length) return <p className="p-4 text-sm text-ink-soft">No database is connected.</p>;
  return (
    <div className="space-y-3 p-4">
      <p className="text-sm text-ink-soft">Rows are shown exactly as stored. Columns are read through the context database: the standard field each maps to, the entity an ID belongs to, and the rules that apply.</p>
      <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Tables">
        {tables.map((t) => <button key={t.name} role="tab" aria-selected={table === t.name} onClick={() => { setTable(t.name); setOffset(0); }} className={cx("shrink-0 rounded-full border px-3 py-1 text-sm", table === t.name ? "border-brand bg-brand text-white" : "border-paper-line bg-white text-ink hover:bg-paper")}><span className="font-mono">{t.name}</span> <span className="opacity-80">{t.mapped}/{t.columns} mapped</span></button>)}
      </div>
      <ErrorNote error={error} />
      {!data ? !error && <Spinner label="Reading rows" /> : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {data.entity ? <span>Each row is a <AreaChip r={data.entity} /></span> : <span className="text-ink-soft">No entity in the context database uses this table.</span>}
            <span className="ml-auto text-ink-soft">Rows {data.offset + 1}–{data.offset + data.rows.length} of {data.total.toLocaleString("en-US")}</span>
          </div>
          {data.rules.length > 0 && (
            <details className="rounded-xl bg-tint-amber-soft px-3 py-2 text-sm">
              <summary className="cursor-pointer font-medium text-tint-amber-ink">{data.rules.length} {data.rules.length === 1 ? "rule applies" : "rules apply"} to these rows</summary>
              <ul className="mt-2 space-y-1">{data.rules.map((r) => <li key={r.id}><NextLink href={itemHref(r.id)} className="font-medium text-ink underline">{r.name}</NextLink> <span className="text-ink-soft">(on {r.via})</span>: {r.statement}</li>)}</ul>
            </details>
          )}
          <ul className="grid gap-2.5 xl:grid-cols-2">{data.rows.map((r, i) => <RowCard key={i} r={r} v={data} />)}</ul>
          <div className="flex gap-2">
            <Button variant="secondary" disabled={!data.offset} onClick={() => setOffset((o) => Math.max(0, o - 20))}>← Previous</Button>
            <Button variant="secondary" disabled={data.offset + data.rows.length >= data.total} onClick={() => setOffset((o) => o + 20)}>Next →</Button>
          </div>
        </>
      )}
    </div>
  );
}

const show = (v: unknown) => (v === null || v === undefined ? "—" : typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) ? v.slice(0, 10) : String(v));

function RowCard({ r, v }: { r: RowView["rows"][number]; v: RowView }) {
  const [open, setOpen] = useState(false);
  const id = v.idColumn ? r.values[v.idColumn] : null;
  const mapped = v.columns.filter((c) => c.field && c.name !== v.idColumn);
  return (
    <li className="rounded-xl border border-paper-line bg-white p-3.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-sm font-semibold text-ink">{v.idColumn ? `${v.idColumn} = ${show(id)}` : `Row ${v.offset + 1}`}</span>
        {r.entities.map((e) => <NextLink key={e.column} href={itemHref(e.entity.id)} title={`${e.column} is a ${e.entity.name} ID`} className="rounded bg-tint-teal-soft px-1.5 py-0.5 font-mono text-xs text-tint-teal-ink hover:underline">{e.value} · {e.entity.name}</NextLink>)}
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
        {mapped.slice(0, 4).map((c) => <div key={c.name} className="min-w-0"><dt className="truncate text-xs text-ink-soft">{c.field!.name}</dt><dd className="truncate text-ink">{show(r.values[c.name])}{c.unit ? ` ${c.unit}` : ""}</dd></div>)}
      </dl>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-2 text-xs font-medium text-brand-deep hover:underline">{open ? "Hide all columns" : `All ${v.columns.length} columns`}</button>
      {open && (
        <div className="mt-2 overflow-x-auto animate-stage-in">
          <table className="w-full text-xs">
            <thead><tr className="text-left text-ink-soft"><th className="py-1 pr-2 font-semibold">Column</th><th className="py-1 pr-2 font-semibold">Value (as stored)</th><th className="py-1 font-semibold">Context database field</th></tr></thead>
            <tbody>{v.columns.map((c) => <tr key={c.name} className="border-t border-paper-line"><td className="py-1 pr-2 font-mono">{c.name}</td><td className="py-1 pr-2 font-mono">{show(r.values[c.name])}</td><td className="py-1">{c.field ? <NextLink href={itemHref(c.field.id)} className="text-brand-deep underline">{c.field.name}</NextLink> : <span className="text-ink-soft">unmapped</span>}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </li>
  );
}
