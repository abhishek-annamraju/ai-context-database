"use client";
/**
 * One item, as a page: who it is (header), what it is (the family-shaped body), how it
 * connects (graph), and, on demand, how the AI uses it, how much to trust it and what
 * changed. One primary action: keep the industry default, or edit it into your own.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button, ErrorNote, cx } from "@/components/ui";
import { api } from "@/lib/client/api";
import { familyOf, missingRequired, type ContextItem } from "@/lib/model/types";
import { tintAt } from "@/lib/tints";
import { AlternativesTab, EvidenceTab, HistoryTab, RelationshipsTab, ScopeTab, TimeTab, UsageTab, type Draft } from "./facets";
import { Graph, neighbourhood } from "./Graph";
import { FamilyBody } from "./profiles";
import { Field, FamilyIcon, ORIGIN_LABEL, Pill, SEV_TONE, STATUS_TONE, Select, attentionFor, isConfirmed, itemById, primaryText, useModel } from "./shared";

const BODY_TITLE: Record<string, string> = { concept: "Meaning", document_class: "Anatomy", entity: "Identity", field: "Specification", rule: "The rule", metric: "Calculation", process: "Lifecycle", role: "Responsibility" };

function More({ title, summary, children }: { title: string; summary: string; children: ReactNode }) {
  return (
    <details className="group rounded-2xl border border-paper-line bg-white shadow-card">
      <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-3 px-5 py-3">
        <span className="min-w-0 flex-1"><span className="block font-semibold text-ink">{title}</span><span className="block truncate text-sm text-ink-soft">{summary}</span></span>
        <span aria-hidden className="text-ink-soft motion-safe:transition-transform motion-safe:duration-200 group-open:rotate-90">›</span>
      </summary>
      <div className="space-y-4 border-t border-paper-line px-5 py-4">{children}</div>
    </details>
  );
}

export function ItemProfile({ id }: { id: string }) {
  const { view, act, go, reload } = useModel();
  const item = itemById(view, id);
  const [d, setD] = useState<Draft | null>(item ? structuredClone(item) : null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState<string | null>(null);
  useEffect(() => setD(item ? structuredClone(item) : null), [item]);
  useEffect(() => { setEditing(false); setSaved(null); setError(null); window.scrollTo({ top: 0 }); }, [id]);

  const siblings = useMemo(() => (item ? view.model.items.filter((i) => i.family === item.family && i.status !== "superseded") : []), [view, item]);
  const graph = useMemo(() => neighbourhood(view.model.items, view.model.links, id), [view, id]);
  const dirty = !!item && !!d && JSON.stringify(item) !== JSON.stringify(d);
  if (!item || !d) return <p className="rounded-xl border border-paper-line bg-white p-5 text-ink">This item no longer exists. <button onClick={() => go({ item: null })} className="font-medium text-brand-deep hover:underline">Back to the model</button></p>;

  const fam = familyOf(item.family);
  const t = tintAt(fam.tint);
  const at = siblings.findIndex((i) => i.id === id);
  const prev = siblings[at - 1], next = siblings[at + 1];
  const att = attentionFor(view, id);
  const confirmed = isConfirmed(item);
  const set = (p: Partial<Draft>) => setD({ ...d, ...p });
  const setIn = <K extends keyof Draft>(k: K, p: Partial<NonNullable<Draft[K]>>) => setD({ ...d, [k]: { ...((d[k] as object) ?? {}), ...p } });
  const run = async (fn: () => Promise<string[]>) => {
    setBusy(true), setError(null), setSaved(null);
    try { setSaved((await fn()).join(". ") || "Saved"); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const save = () => run(async () => {
    const patch: Partial<ContextItem> = {};
    for (const k of Object.keys({ ...item, ...d }) as (keyof ContextItem)[]) if (JSON.stringify(d[k]) !== JSON.stringify(item[k])) (patch as Record<string, unknown>)[k] = d[k];
    const r = await act([{ type: "update_item", id, patch }], editing ? "Edited the profile" : "Edited details");
    setEditing(false);
    return r;
  });
  const review = (choice: "keep" | "undo") => run(async () => {
    await api("/api/model", { method: "POST", json: { op: "review", decisions: [{ id, choice }] } });
    await reload();
    return [choice === "keep" ? `Kept "${item.name}" as your own` : "Back to the industry default"];
  });
  const primary = item.family === "concept" ? "definition" : "description";

  return (
    <article aria-labelledby="item-title" className="animate-stage-in space-y-5 pb-24">
      <nav aria-label="Item navigation" className="flex flex-wrap items-center gap-2 text-sm">
        <button onClick={() => go({ view: "collection", family: item.family, item: null })} className="inline-flex min-h-[40px] items-center gap-1 rounded-lg px-2 font-medium text-brand-deep hover:bg-brand-soft">← {fam.label}</button>
        <span className="flex-1" />
        <span className="text-ink-soft">{at + 1} of {siblings.length}</span>
        <button disabled={!prev} onClick={() => prev && go({ item: prev.id })} aria-label={prev ? `Previous: ${prev.name}` : "No previous item"} className="grid h-10 w-10 place-items-center rounded-lg border border-paper-line bg-white text-ink hover:bg-brand-soft disabled:opacity-40">‹</button>
        <button disabled={!next} onClick={() => next && go({ item: next.id })} aria-label={next ? `Next: ${next.name}` : "No next item"} className="grid h-10 w-10 place-items-center rounded-lg border border-paper-line bg-white text-ink hover:bg-brand-soft disabled:opacity-40">›</button>
      </nav>


      <header className={cx("relative overflow-hidden rounded-3xl border-2 p-5 sm:p-6", t.card)}>
        <div aria-hidden className={cx("pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full opacity-15", t.tile)} />
        <div className="relative flex flex-wrap items-start gap-4">
          <FamilyIcon family={item.family} size="lg" />
          <div className="min-w-0 flex-1">
            <div className={cx("text-xs font-semibold uppercase tracking-widest", t.ink)}>{fam.singular}{item.subtype && item.subtype !== "term" ? ` · ${item.subtype.replace(/_/g, " ")}` : ""}</div>
            {editing ? <div className="mt-1 max-w-md"><Field label="Name" value={d.name} onChange={(v) => set({ name: v })} /></div>
              : <h2 id="item-title" className="mt-0.5 font-serif text-2xl font-semibold leading-tight text-ink">{item.name}</h2>}
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <Pill className={STATUS_TONE[item.status]}>{item.status}</Pill>
              <Pill className="bg-white/80 text-ink">{item.criticality} criticality</Pill>
              {item.required && <Pill className="bg-tint-indigo-ink text-white">needed by your questions</Pill>}
              {confirmed ? <Pill className="bg-ok-soft text-tint-teal-ink">✓ Confirmed by {item.evidence!.verified!.by}</Pill> : <Pill className="bg-white/80 text-ink">Industry default</Pill>}
              {item.owner && <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 py-0.5 pl-0.5 pr-2 text-xs font-medium text-ink"><span aria-hidden className={cx("grid h-5 w-5 place-items-center rounded-full text-[10px] font-bold", t.tile)}>{item.owner.split(" ").map((w) => w[0]).join("").slice(0, 2)}</span>{item.owner}</span>}
              {item.time?.reviewEveryDays && <span className="text-xs text-ink">· review every {item.time.reviewEveryDays} days</span>}
            </div>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            {!confirmed && !editing && <Button variant="primary" disabled={busy} onClick={() => review("keep")}>✓ Keep as is</Button>}
            {confirmed && !editing && <Button variant="ghost" disabled={busy} onClick={() => review("undo")}>Undo confirm</Button>}
            {!editing ? <Button variant="secondary" onClick={() => setEditing(true)}><span aria-hidden className="mr-1">✎</span>Edit</Button>
              : <Button variant="ghost" onClick={() => (setEditing(false), setD(structuredClone(item)))}>Cancel editing</Button>}
            <ItemMenu d={d} run={run} />
          </div>
        </div>
        <div className="relative mt-4">
          {editing ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2"><Field label={primary === "definition" ? "Definition" : "Description"} multiline value={(primary === "definition" ? d.meaning?.definition : d.description) ?? ""} onChange={(v) => (primary === "definition" ? setIn("meaning", { definition: v || undefined }) : set({ description: v || undefined }))} /></div>
              <Field label="Owner" value={d.owner ?? ""} onChange={(v) => set({ owner: v || undefined })} />
              <Select label="Business criticality" value={d.criticality} onChange={(v) => set({ criticality: v as Draft["criticality"] })} options={["critical", "high", "medium", "low"].map((s) => ({ value: s, label: s }))} />
            </div>
          ) : <p className="max-w-3xl text-base leading-relaxed text-ink">{primaryText(item) || <span className="text-ink-soft">Add a {primary} so answers don&apos;t have to guess.</span>}</p>}
        </div>
      </header>

      {att.length > 0 && (
        <ul className="space-y-2" aria-label="Needs attention">
          {att.map((f) => <li key={f.id} className={cx("rounded-xl border px-4 py-2.5 text-sm", SEV_TONE[f.severity])}><strong className="mr-1 uppercase">{f.severity}</strong>{f.title}. <span className="text-ink">{f.fix}</span></li>)}
        </ul>
      )}


      <section aria-label={BODY_TITLE[item.family] ?? "Details"}>
        <FamilyBody d={d} set={set} setIn={setIn} editing={editing} />
      </section>
      <SupportedBy id={id} />
      {d.ambiguity && d.ambiguity.alternatives.length > 0 && (
        <section className="rounded-2xl border-2 border-tint-violet-line bg-white p-5 shadow-card" aria-label="Meanings">
          <h3 className="font-serif text-lg font-semibold text-ink">Meanings in play</h3>
          <div className="mt-3 space-y-4"><AlternativesTab d={d} setIn={setIn} run={run} /></div>
        </section>
      )}


      <section className="rounded-2xl border border-paper-line bg-white p-5 shadow-card" aria-labelledby="conn-h">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="conn-h" className="font-serif text-lg font-semibold text-ink">Connections</h3>
          <button onClick={() => go({ view: "relationships", item: null, family: id })} className="text-sm font-medium text-brand-deep hover:underline">Open in the model map →</button>
        </div>
        <p className="text-sm text-ink-soft">{graph.edges.length ? `${view.model.links.filter((l) => l.src === id || l.dst === id).length} direct links. Click any node to go there.` : "No links yet."}</p>
        <div className="mt-3"><Graph key={id} nodes={graph.nodes} edges={graph.edges} center={id} onOpen={(x) => x !== id && go({ item: x })} label={`${item.name} and the items it connects to`} height="h-[300px] sm:h-[380px]" /></div>
      </section>


      <div className="space-y-3">
        <More title="Edit relationships" summary="Add or remove links to other items"><RelationshipsTab d={d} run={run} /></More>
        <More title="How the AI uses it" summary={item.usage?.answerFormat ?? "Search terms, when to apply, when to ask, answer format"}><UsageTab d={d} setIn={setIn} /><ScopeTab d={d} setIn={setIn} /></More>
        <More title="Trust & freshness" summary={confirmed ? `Confirmed ${item.evidence!.verified!.at}` : `${(view.evidence[id] ?? []).length} sources · industry default until confirmed`}><EvidenceTab d={d} set={set} setIn={setIn} /><TimeTab d={d} setIn={setIn} /></More>
        <More title="Activity & origin" summary={item.origins.map((o) => ORIGIN_LABEL[o.kind] ?? o.kind).filter((x, i, a) => a.indexOf(x) === i).join(" · ")}>
          <ul className="space-y-1.5">{item.origins.map((o, i) => <li key={i} className="flex items-start gap-2 text-sm"><Pill className="bg-tint-violet-soft text-tint-violet-ink">{ORIGIN_LABEL[o.kind] ?? o.kind}</Pill><span className="text-ink">{o.note}</span></li>)}</ul>
          <HistoryTab d={d} setIn={setIn} />
        </More>
      </div>


      {(dirty || !!saved || !!error) && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-paper-line bg-white/95 px-4 py-3 shadow-lift backdrop-blur animate-stage-in" role="region" aria-label="Save changes">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1 text-sm" aria-live="polite">
              <ErrorNote error={error} />
              {saved && !error && !dirty && <span className="text-tint-teal-ink">✓ {saved}</span>}
              {dirty && <span className="text-ink">Unsaved changes{missingRequired(d).length ? ` · still to fill: ${missingRequired(d).map((p) => p.split(".").pop()).join(", ")}` : ""}</span>}
            </div>
            {dirty ? <>
              <Button variant="ghost" disabled={busy} onClick={() => setD(structuredClone(item))}>Discard</Button>
              <Button variant="primary" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save changes"}</Button>
            </> : <Button variant="ghost" onClick={() => (setSaved(null), setError(null))}>Dismiss</Button>}
          </div>
        </div>
      )}
    </article>
  );
}

/** Merge, split, deprecate or restore: kept out of the way in a menu. */
function ItemMenu({ d, run }: { d: Draft; run: (fn: () => Promise<string[]>) => Promise<void> }) {
  const { view, act, go } = useModel();
  const [mergeInto, setMergeInto] = useState("");
  const [split, setSplit] = useState(["", ""]);
  const same = view.model.items.filter((i) => i.family === d.family && i.id !== d.id && i.status !== "superseded");
  return (
    <details className="relative">
      <summary className="inline-flex min-h-[40px] cursor-pointer list-none items-center rounded-xl border border-paper-edge bg-white px-3 text-sm font-medium text-ink hover:bg-paper" aria-label="More actions">⋯</summary>
      <div className="absolute right-0 z-20 mt-2 w-[min(340px,85vw)] space-y-4 rounded-2xl border border-paper-line bg-white p-4 shadow-lift">
        <div className="flex items-end gap-2">
          <div className="flex-1"><Select label="Merge this into" value={mergeInto} onChange={setMergeInto} options={[{ value: "", label: "Choose…" }, ...same.map((i) => ({ value: i.id, label: i.name }))]} /></div>
          <Button variant="secondary" disabled={!mergeInto} onClick={() => run(async () => { const r = await act([{ type: "merge", keep: mergeInto, drop: d.id }], "Merged in Step 2"); go({ item: mergeInto }); return r; })}>Merge</Button>
        </div>
        <div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Split into" value={split[0]} onChange={(v) => setSplit([v, split[1]])} placeholder="First" />
            <Field label="and" value={split[1]} onChange={(v) => setSplit([split[0], v])} placeholder="Second" />
          </div>
          <Button className="mt-2" variant="secondary" disabled={!split[0].trim() || !split[1].trim()} onClick={() => run(() => act([{ type: "split", id: d.id, into: split.map((name) => ({ name: name.trim() })) }], "Split in Step 2"))}>Split</Button>
        </div>
        <div>
          {d.status === "deprecated"
            ? <Button variant="secondary" onClick={() => run(() => act([{ type: "set_status", id: d.id, status: "draft" }], "Restored in Step 2"))}>Restore</Button>
            : <Button variant="danger" onClick={() => run(() => act([{ type: "set_status", id: d.id, status: "deprecated", reason: "Retired in Step 2" }], "Retired in Step 2"))}>Deprecate</Button>}
          <p className="mt-1 text-xs text-ink-soft">Deprecated items stay in history and can be restored.</p>
        </div>
      </div>
    </details>
  );
}

/** The extracted passages and database columns that support this item, each one click from its source in Step 4. */
function SupportedBy({ id }: { id: string }) {
  const { view } = useModel();
  const ev = view.evidence[id] ?? [];
  const frags = ev.filter((e) => e.kind === "fragment");
  const cols = ev.filter((e) => e.kind === "schema");
  const docs = ev.filter((e) => e.kind === "document");
  if (!view.extracted && !cols.length) return (
    <p className="rounded-2xl border border-dashed border-paper-edge bg-white px-5 py-3 text-sm text-ink-soft">No extracted information supports this yet. <a href="/steps/context" className="font-medium text-brand-deep underline">Tag & extract in Step 4</a> to attach source passages.</p>
  );
  const table = (ref: string) => ref.split(".")[1];
  return (
    <section className="rounded-2xl border border-paper-line bg-white p-5 shadow-card" aria-labelledby="sup-h">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="sup-h" className="font-serif text-lg font-semibold text-ink">Supported by</h3>
        {frags.length > 0 && <a href={`/steps/context?item=${encodeURIComponent(id)}`} className="text-sm font-medium text-brand-deep hover:underline">See all in Extraction →</a>}
      </div>
      {!frags.length && !cols.length && !docs.length ? <p className="mt-1 text-sm text-ink-soft">Nothing extracted so far states it. It rests on the industry default and your Step 1 answers.</p> : (
        <ul className="mt-2 space-y-2">
          {frags.slice(0, 4).map((e) => (
            <li key={e.ref} className="rounded-xl border border-paper-line p-3">
              <a href={`/steps/context?fragment=${encodeURIComponent(e.ref)}`} className="text-sm font-semibold text-ink hover:underline">{e.label}</a>
              {e.quote && <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{e.quote}</p>}
              <p className="mt-1 text-xs text-ink-soft">Extracted passage{e.authority ? ` · ${e.authority}` : ""}{e.owner ? ` · ${e.owner}` : ""}</p>
            </li>
          ))}
          {frags.length > 4 && <li className="text-sm text-ink-soft">and {frags.length - 4} more extracted passages</li>}
          {cols.length > 0 && (
            <li className="flex flex-wrap items-center gap-1.5 text-sm">
              <span className="text-ink-soft">Database:</span>
              {cols.slice(0, 6).map((e) => <a key={e.ref} href={`/steps/context?view=rows&table=${encodeURIComponent(table(e.ref))}`} className="rounded bg-tint-violet-soft px-1.5 py-0.5 font-mono text-xs text-tint-violet-ink hover:underline">{e.label}</a>)}
            </li>
          )}
          {docs.length > 0 && <li className="text-sm text-ink-soft">Documents of this class: {docs.map((e) => e.label).join(", ")}</li>}
        </ul>
      )}
    </section>
  );
}
