"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Button, ErrorNote, Spinner, Tabs, cx } from "@/components/ui";
import { api } from "@/lib/client/api";
import { LINK_KINDS, familyOf, missingRequired, type Alternative, type ContextItem, type ModelLinkKind } from "@/lib/model/types";
import { Empty, Field, FamilyIcon, ListField, ORIGIN_LABEL, Pill, SEV_TONE, STATUS_TONE, Select, attentionFor, itemById, nameOf, useModel } from "./shared";

const TABS = [
  { id: "overview", label: "Overview" }, { id: "alternatives", label: "Meanings" }, { id: "scope", label: "Scope & importance" }, { id: "evidence", label: "Evidence" },
  { id: "time", label: "Time" }, { id: "relationships", label: "Relationships" }, { id: "usage", label: "Usage" }, { id: "history", label: "History" },
];
type Draft = ContextItem;

/** One item, every dimension: read it, edit it, see where it came from and what changed. */
export function ItemDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { view, act } = useModel();
  const item = itemById(view, id);
  const [tab, setTab] = useState("overview");
  const [d, setD] = useState<Draft | null>(item ? structuredClone(item) : null);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const back = useRef<Element | null>(null);

  useEffect(() => setD(item ? structuredClone(item) : null), [item]);
  useEffect(() => {
    back.current = document.activeElement;
    panel.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("keydown", esc);
      (back.current as HTMLElement | null)?.focus?.();
    };
  }, [onClose]);

  const dirty = useMemo(() => !!item && !!d && JSON.stringify(item) !== JSON.stringify(d), [item, d]);
  if (!item || !d) return null;
  const set = (patch: Partial<Draft>) => setD({ ...d, ...patch });
  const setIn = <K extends keyof Draft>(k: K, patch: Partial<NonNullable<Draft[K]>>) => setD({ ...d, [k]: { ...((d[k] as object) ?? {}), ...patch } });
  const run = async (fn: () => Promise<string[]>) => {
    setBusy(true), setError(null), setSaved(null);
    try {
      const done = await fn();
      setSaved(done.join(". ") || "Saved");
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const save = () => run(() => {
    const patch: Partial<ContextItem> = {};
    for (const k of Object.keys(d) as (keyof ContextItem)[]) if (JSON.stringify(d[k]) !== JSON.stringify(item[k])) (patch as Record<string, unknown>)[k] = d[k];
    return act([{ type: "update_item", id: item.id, patch }], `Edited ${TABS.find((t) => t.id === tab)?.label.toLowerCase()}`);
  });
  const fam = familyOf(item.family);
  const att = attentionFor(view, item.id);

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="presentation">
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} aria-hidden />
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="item-title" className="relative flex h-full w-full max-w-[760px] flex-col bg-paper shadow-lift outline-none">
        <header className="flex items-start gap-3 border-b border-paper-line bg-white px-5 py-4">
          <FamilyIcon family={item.family} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{fam.singular}{item.subtype ? ` · ${item.subtype}` : ""}</div>
            <h2 id="item-title" className="font-serif text-2xl font-semibold leading-tight text-ink">{item.name}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <code className="text-xs text-ink-soft">{item.id}</code>
              <Pill className={STATUS_TONE[item.status]}>{item.status}</Pill>
              <Pill className="bg-paper-peri text-ink">v{item.version}</Pill>
              {item.required && <Pill className="bg-tint-indigo-soft text-tint-indigo-ink">needed by a question</Pill>}
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-xl text-ink hover:bg-paper"><Icon name="x" className="h-5 w-5" /></button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {att.length > 0 && (
            <ul className="mb-4 space-y-2" aria-label="Needs attention">
              {att.map((f) => <li key={f.id} className={cx("rounded-xl border px-3 py-2 text-sm", SEV_TONE[f.severity])}><strong className="mr-1 uppercase">{f.severity}</strong>{f.title}. <span className="text-ink">{f.fix}</span></li>)}
            </ul>
          )}
          <Tabs label="Item details" tabs={TABS} active={tab} onChange={setTab} />
          <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="space-y-4">
            {tab === "overview" && <OverviewTab d={d} set={set} setIn={setIn} run={run} />}
            {tab === "alternatives" && <AlternativesTab d={d} setIn={setIn} run={run} />}
            {tab === "scope" && <ScopeTab d={d} setIn={setIn} />}
            {tab === "evidence" && <EvidenceTab d={d} set={set} setIn={setIn} />}
            {tab === "time" && <TimeTab d={d} setIn={setIn} />}
            {tab === "relationships" && <RelationshipsTab d={d} run={run} />}
            {tab === "usage" && <UsageTab d={d} setIn={setIn} />}
            {tab === "history" && <HistoryTab d={d} setIn={setIn} />}
          </div>
        </div>
        <footer className="flex flex-wrap items-center gap-3 border-t border-paper-line bg-white px-5 py-3">
          <div className="min-w-0 flex-1 text-sm" aria-live="polite">
            <ErrorNote error={error} />
            {saved && !error && <span className="text-tint-teal-ink">✓ {saved}</span>}
            {!saved && !error && dirty && <span className="text-ink-soft">Unsaved changes</span>}
            {!dirty && !saved && !error && missingRequired(item).length > 0 && <span className="text-ink-soft">Still to fill: {missingRequired(item).map((p) => p.split(".").pop()).join(", ")}</span>}
          </div>
          <Button variant="ghost" disabled={!dirty || busy} onClick={() => setD(structuredClone(item))}>Discard</Button>
          <Button variant="primary" disabled={!dirty || busy} onClick={save}>{busy ? "Saving…" : "Save changes"}</Button>
        </footer>
      </div>
    </div>
  );
}

type SetIn = <K extends keyof Draft>(k: K, patch: Partial<NonNullable<Draft[K]>>) => void;
type Run = (fn: () => Promise<string[]>) => Promise<void>;

function OverviewTab({ d, set, setIn, run }: { d: Draft; set: (p: Partial<Draft>) => void; setIn: SetIn; run: Run }) {
  const { view, act, go } = useModel();
  const fam = familyOf(d.family);
  const [mergeInto, setMergeInto] = useState("");
  const [split, setSplit] = useState(["", ""]);
  const [test, setTest] = useState(String(d.spec?.example ?? ""));
  const same = view.model.items.filter((i) => i.family === d.family && i.id !== d.id && i.status !== "superseded");
  const pattern = typeof d.spec?.id_pattern === "string" ? d.spec.id_pattern : null;
  let patternOk: boolean | null = null;
  try {
    patternOk = pattern && test ? new RegExp(`^(?:${pattern})$`).test(test) : null;
  } catch {
    patternOk = false;
  }
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" value={d.name} onChange={(v) => set({ name: v })} />
        <Field label="Preferred label" value={d.label ?? ""} onChange={(v) => set({ label: v || undefined })} />
        <Select label="Status" value={d.status} onChange={(v) => set({ status: v as Draft["status"] })} options={["draft", "active", "deprecated", "superseded"].map((s) => ({ value: s, label: s }))} />
        <Field label="Owner" value={d.owner ?? ""} onChange={(v) => set({ owner: v || undefined })} placeholder="Who is accountable" />
        <Select label="Business criticality" value={d.criticality} onChange={(v) => set({ criticality: v as Draft["criticality"] })} options={["critical", "high", "medium", "low"].map((s) => ({ value: s, label: s }))} />
        <Field label="Topic" value={d.classification?.topic ?? ""} onChange={(v) => setIn("classification", { topic: v || undefined })} />
      </div>
      <Field label="Description" multiline value={d.description ?? ""} onChange={(v) => set({ description: v || undefined })} />
      <Field label="Preferred definition" multiline value={d.meaning?.definition ?? ""} onChange={(v) => setIn("meaning", { definition: v || undefined })} />
      <div className="grid gap-3 sm:grid-cols-2">
        <ListField label="Synonyms & aliases" value={d.meaning?.synonyms} onChange={(v) => setIn("meaning", { synonyms: v })} />
        <ListField label="Abbreviations" value={d.meaning?.abbreviations} onChange={(v) => setIn("meaning", { abbreviations: v })} />
        <Field label="Literal meaning" value={d.meaning?.literal ?? ""} onChange={(v) => setIn("meaning", { literal: v || undefined })} />
        <Field label="Intended meaning" value={d.meaning?.intended ?? ""} onChange={(v) => setIn("meaning", { intended: v || undefined })} />
        <ListField label="Examples" value={d.meaning?.examples} onChange={(v) => setIn("meaning", { examples: v })} />
        <ListField label="Counterexamples" value={d.meaning?.counterexamples} onChange={(v) => setIn("meaning", { counterexamples: v })} />
        <ListField label="Assumptions" value={d.meaning?.assumptions} onChange={(v) => setIn("meaning", { assumptions: v })} />
        <ListField label="Known misunderstandings" value={d.meaning?.misunderstandings} onChange={(v) => setIn("meaning", { misunderstandings: v })} />
        <ListField label="Tags" value={d.classification?.tags} onChange={(v) => setIn("classification", { tags: v })} />
      </div>
      {fam.specFields.length > 0 && (
        <fieldset className="rounded-xl border border-paper-line bg-white p-4">
          <legend className="px-1 text-sm font-semibold text-ink">{fam.singular} details</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {fam.specFields.map((sf) => sf.kind === "list"
              ? <ListField key={sf.key} label={sf.label} value={(d.spec?.[sf.key] as string[] | undefined) ?? []} onChange={(v) => setIn("spec", { [sf.key]: v })} />
              : <Field key={sf.key} label={sf.label} value={String(d.spec?.[sf.key] ?? "")} onChange={(v) => setIn("spec", { [sf.key]: v || undefined })} />)}
          </div>
          {pattern && (
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <div className="w-48"><Field label="Test an ID" value={test} onChange={setTest} /></div>
              <span className={cx("text-sm font-medium", patternOk ? "text-tint-teal-ink" : "text-bad")} aria-live="polite">{patternOk === null ? "" : patternOk ? "✓ matches the pattern" : "✗ doesn't match"}</span>
            </div>
          )}
        </fieldset>
      )}
      <section aria-labelledby="origin-h">
        <h3 id="origin-h" className="text-sm font-semibold text-ink">Why this is in the model</h3>
        <ul className="mt-2 space-y-1.5">
          {d.origins.map((o, i) => <li key={i} className="flex items-start gap-2 text-sm"><Pill className="bg-tint-violet-soft text-tint-violet-ink">{ORIGIN_LABEL[o.kind] ?? o.kind}</Pill><span className="text-ink">{o.note}</span></li>)}
        </ul>
      </section>
      <section aria-labelledby="actions-h" className="rounded-xl border border-paper-line bg-white p-4">
        <h3 id="actions-h" className="text-sm font-semibold text-ink">More actions</h3>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div className="flex items-end gap-2">
            <div className="flex-1"><Select label="Merge this into" value={mergeInto} onChange={setMergeInto} options={[{ value: "", label: "Choose…" }, ...same.map((i) => ({ value: i.id, label: i.name }))]} /></div>
            <Button variant="secondary" disabled={!mergeInto} onClick={() => run(async () => { const r = await act([{ type: "merge", keep: mergeInto, drop: d.id }], "Merged in Step 2"); go({ item: mergeInto }); return r; })}>Merge</Button>
          </div>
          <div className="flex items-end gap-2">
            <div className="grid flex-1 grid-cols-2 gap-2">
              <Field label="Split into" value={split[0]} onChange={(v) => setSplit([v, split[1]])} placeholder="First" />
              <Field label="and" value={split[1]} onChange={(v) => setSplit([split[0], v])} placeholder="Second" />
            </div>
            <Button variant="secondary" disabled={!split[0].trim() || !split[1].trim()} onClick={() => run(() => act([{ type: "split", id: d.id, into: split.map((name) => ({ name: name.trim() })) }], "Split in Step 2"))}>Split</Button>
          </div>
          <div>
            {d.status === "deprecated"
              ? <Button variant="secondary" onClick={() => run(() => act([{ type: "set_status", id: d.id, status: "draft" }], "Restored in Step 2"))}>Restore</Button>
              : <Button variant="danger" onClick={() => run(() => act([{ type: "set_status", id: d.id, status: "deprecated", reason: "Retired in Step 2" }], "Retired in Step 2"))}>Deprecate</Button>}
            <p className="mt-1 text-xs text-ink-soft">Deprecated items stay in history and can be restored.</p>
          </div>
        </div>
      </section>
    </>
  );
}

function AlternativesTab({ d, setIn, run }: { d: Draft; setIn: SetIn; run: Run }) {
  const { act } = useModel();
  const [n, setN] = useState<{ label: string; definition: string; relation: Alternative["relation"]; scope: string }>({ label: "", definition: "", relation: "competing", scope: "" });
  const a = d.ambiguity;
  const RES: Record<string, string> = { resolved: "Settled: one meaning applies", scoped: "Each team keeps its own meaning", open: "Open: needs a decision", not_ambiguous: "One meaning" };
  return (
    <>
      <p className="text-sm text-ink-soft">Competing, scoped, equivalent or rejected meanings, kept as records so answers can say which one they used, or ask.</p>
      <div className="rounded-xl border border-paper-line bg-white p-4">
        <div className="text-sm"><span className="font-semibold text-ink">Status:</span> {a ? RES[a.resolution] : "One meaning (no alternatives recorded)"}{a?.defaultScope ? ` · default: ${a.defaultScope}` : ""}</div>
        {a && <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Disambiguation question" value={a.question ?? ""} onChange={(v) => setIn("ambiguity", { question: v })} />
          <Field label="How to decide" value={a.criteria ?? ""} onChange={(v) => setIn("ambiguity", { criteria: v })} />
          {a.alternatives.some((x) => x.scope) && <Select label="Default scope" value={a.defaultScope ?? ""} onChange={(v) => setIn("ambiguity", { defaultScope: v || undefined })} options={[{ value: "", label: "None (ask)" }, ...[...new Set(a.alternatives.map((x) => x.scope).filter(Boolean) as string[])].map((s) => ({ value: s, label: s }))]} />}
        </div>}
      </div>
      {a?.alternatives.length ? (
        <ul className="space-y-2">
          {a.alternatives.map((x) => (
            <li key={x.id} className={cx("rounded-xl border bg-white p-4", x.status === "chosen" ? "border-ok" : "border-paper-line")}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5"><span className="font-semibold text-ink">{x.label}</span>
                    <Pill className={x.status === "chosen" ? "bg-ok-soft text-tint-teal-ink" : x.status === "rejected" ? "bg-bad-soft text-bad" : "bg-paper-peri text-ink"}>{x.status}</Pill>
                    <Pill className="bg-tint-cyan-soft text-tint-cyan-ink">{x.relation.replace("_", " ")}</Pill>{x.scope && <Pill className="bg-tint-teal-soft text-tint-teal-ink">{x.scope}</Pill>}</div>
                  <p className="mt-1 text-sm text-ink">{x.definition}</p>
                  {x.reason && <p className="mt-1 text-xs text-ink-soft">Why: {x.reason}</p>}
                </div>
                {x.status !== "chosen" && <Button variant="secondary" onClick={() => run(() => act([{ type: "resolve", id: d.id, choose: x.id }], `Chose "${x.label}"`))}>Use this meaning</Button>}
              </div>
            </li>
          ))}
        </ul>
      ) : <Empty>No alternative meanings recorded. Add one if people use this term differently.</Empty>}
      <fieldset className="rounded-xl border border-paper-line bg-white p-4">
        <legend className="px-1 text-sm font-semibold text-ink">Add a meaning</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Label" value={n.label} onChange={(v) => setN({ ...n, label: v })} />
          <Select label="Relation" value={n.relation} onChange={(v) => setN({ ...n, relation: v as Alternative["relation"] })} options={[{ value: "competing", label: "Competing (one should win)" }, { value: "scoped_variant", label: "Scoped variant (per team)" }, { value: "equivalent", label: "Equivalent" }, { value: "distinct", label: "Similar but distinct" }]} />
          <div className="sm:col-span-2"><Field label="Definition" value={n.definition} onChange={(v) => setN({ ...n, definition: v })} /></div>
          <Field label="Scope (team, optional)" value={n.scope} onChange={(v) => setN({ ...n, scope: v })} />
        </div>
        <Button className="mt-3" variant="secondary" disabled={!n.label.trim() || !n.definition.trim()} onClick={() => run(async () => { const r = await act([{ type: "add_alternative", id: d.id, alternative: { label: n.label.trim(), definition: n.definition.trim(), relation: n.relation, scope: n.scope.trim() || undefined } }], "Added a meaning"); setN({ label: "", definition: "", relation: "competing", scope: "" }); return r; })}>Add meaning</Button>
      </fieldset>
    </>
  );
}

function ScopeTab({ d, setIn }: { d: Draft; setIn: SetIn }) {
  const s = d.scope ?? {};
  const imp = d.importance ?? {};
  return (
    <>
      <h3 className="text-sm font-semibold text-ink">Where it applies</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <ListField label="Teams" value={s.teams} onChange={(v) => setIn("scope", { teams: v })} />
        <ListField label="Roles" value={s.roles} onChange={(v) => setIn("scope", { roles: v })} />
        <ListField label="Locations" value={s.locations} onChange={(v) => setIn("scope", { locations: v })} />
        <ListField label="Products" value={s.products} onChange={(v) => setIn("scope", { products: v })} />
        <ListField label="Entities" value={s.entities} onChange={(v) => setIn("scope", { entities: v })} />
        <ListField label="Workflows" value={s.workflows} onChange={(v) => setIn("scope", { workflows: v })} />
        <ListField label="Conditions" value={s.conditions} onChange={(v) => setIn("scope", { conditions: v })} />
        <ListField label="Exclusions (when it does not apply)" value={s.exclusions} onChange={(v) => setIn("scope", { exclusions: v })} />
        <Field label="Effective from" type="date" value={s.effectiveFrom ?? ""} onChange={(v) => setIn("scope", { effectiveFrom: v || undefined })} />
        <Field label="Effective to" type="date" value={s.effectiveTo ?? ""} onChange={(v) => setIn("scope", { effectiveTo: v || undefined })} />
        <Field label="Default scope" value={s.defaultScope ?? ""} onChange={(v) => setIn("scope", { defaultScope: v || undefined })} />
        <Field label="Inherited from" value={s.inheritedFrom ?? ""} onChange={(v) => setIn("scope", { inheritedFrom: v || undefined })} placeholder="Item id" />
      </div>
      <h3 className="pt-2 text-sm font-semibold text-ink">Importance</h3>
      <p className="text-xs text-ink-soft">Stable importance only. How relevant an item is to a particular question is decided when the question is asked, not stored here.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="inline-flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={!!imp.mandatory} onChange={(e) => setIn("importance", { mandatory: e.target.checked })} className="accent-brand" /> Mandatory context (must be present to answer)</label>
        <Select label="How often it's used" value={imp.frequency ?? ""} onChange={(v) => setIn("importance", { frequency: (v || undefined) as "daily" })} options={[{ value: "", label: "Unknown" }, ...["daily", "weekly", "monthly", "rare"].map((f) => ({ value: f, label: f }))]} />
        <Field label="Risk if missing or wrong" value={imp.risk ?? ""} onChange={(v) => setIn("importance", { risk: v || undefined })} />
        <ListField label="Downstream impact" value={imp.impact} onChange={(v) => setIn("importance", { impact: v })} />
      </div>
      {!!imp.areas?.length && <p className="text-sm text-ink">Focus areas: {imp.areas.join(", ")}</p>}
    </>
  );
}

function EvidenceTab({ d, set, setIn }: { d: Draft; set: (p: Partial<Draft>) => void; setIn: SetIn }) {
  const { view, me } = useModel();
  const ev = view.evidence[d.id] ?? [];
  const where = (k: string, ref: string) => (k === "fragment" ? `/steps/context?fragment=${encodeURIComponent(ref)}` : k === "document" || k === "schema" ? "/steps/sources" : null);
  return (
    <>
      <p className="text-sm text-ink-soft">Only evidence that exists is shown: extracted passages (Step 5), columns in the connected database, and documents classified by title. Before extraction, concepts and rules have no source evidence yet.</p>
      {ev.length ? (
        <ul className="space-y-2">
          {ev.map((e, i) => (
            <li key={i} className="rounded-xl border border-paper-line bg-white p-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium text-ink">{e.label}</span>
                <Pill className="bg-paper-peri text-ink">{e.kind}</Pill>
                <Pill className={e.directness === "direct" ? "bg-ok-soft text-tint-teal-ink" : "bg-tint-amber-soft text-tint-amber-ink"}>{e.directness}</Pill>
                {!e.supports && <Pill className="bg-bad-soft text-bad">contradicts / superseded</Pill>}
              </div>
              {e.quote && <blockquote className="mt-2 whitespace-pre-line border-l-4 border-tint-indigo-line pl-3 text-sm text-ink">{e.quote}</blockquote>}
              <div className="mt-2 flex flex-wrap gap-x-4 text-xs text-ink-soft">{e.authority && <span>{e.authority}</span>}{e.owner && <span>Owner: {e.owner}</span>}{where(e.kind, e.ref) && <Link href={where(e.kind, e.ref)!} className="font-medium text-brand-deep hover:underline">Open source →</Link>}</div>
            </li>
          ))}
        </ul>
      ) : <Empty>No source evidence yet. {view.extracted ? "Nothing extracted so far states it." : "Extraction (Step 5) attaches the passages that state it."}</Empty>}
      <div className="rounded-xl border border-paper-line bg-white p-4">
        <div className="text-sm text-ink">{d.evidence?.verified ? <>Verified by <strong>{d.evidence.verified.by}</strong> on {d.evidence.verified.at}</> : "Not verified by a person yet."}</div>
        <Button className="mt-2" variant="secondary" onClick={() => { const at = new Date().toISOString().slice(0, 10); set({ evidence: { ...d.evidence, verified: { by: me, at } }, time: { ...d.time, lastVerified: at } }); }}>Mark verified by me</Button>
        <div className="mt-3"><ListField label="Evidence gaps" value={d.evidence?.gaps} onChange={(v) => setIn("evidence", { gaps: v })} hint="What source would settle this? One per line." /></div>
      </div>
    </>
  );
}

function TimeTab({ d, setIn }: { d: Draft; setIn: SetIn }) {
  const t = d.time ?? {};
  const today = new Date().toISOString().slice(0, 10);
  const overdue = t.lastVerified && t.reviewEveryDays ? Date.parse(today) - Date.parse(t.lastVerified) > t.reviewEveryDays * 864e5 : false;
  const expired = !!t.validUntil && t.validUntil < today;
  return (
    <>
      <div className={cx("rounded-xl border px-4 py-2 text-sm", expired || overdue ? SEV_TONE.warning : "border-paper-line bg-white text-ink")} role="status">
        {expired ? `Expired on ${t.validUntil}.` : overdue ? `Overdue for review (every ${t.reviewEveryDays} days).` : t.lastVerified ? `Fresh: last verified ${t.lastVerified}.` : "Not verified yet."}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Valid from" type="date" value={t.validFrom ?? ""} onChange={(v) => setIn("time", { validFrom: v || undefined })} />
        <Field label="Valid until" type="date" value={t.validUntil ?? ""} onChange={(v) => setIn("time", { validUntil: v || undefined })} />
        <Field label="Recorded" value={t.recordedAt ?? ""} onChange={() => {}} hint="When it entered the model" />
        <Field label="Last verified" type="date" value={t.lastVerified ?? ""} onChange={(v) => setIn("time", { lastVerified: v || undefined })} />
        <Field label="Last reviewed" type="date" value={t.lastReviewed ?? ""} onChange={(v) => setIn("time", { lastReviewed: v || undefined })} />
        <Field label="Review every (days)" type="number" value={t.reviewEveryDays ? String(t.reviewEveryDays) : ""} onChange={(v) => setIn("time", { reviewEveryDays: v ? Number(v) : undefined })} />
        <Field label="How often it changes" value={t.changeFrequency ?? ""} onChange={(v) => setIn("time", { changeFrequency: v || undefined })} />
        <Field label="Superseded by" value={t.supersededBy ?? ""} onChange={(v) => setIn("time", { supersededBy: v || undefined })} placeholder="Item id" />
      </div>
      <Button variant="secondary" onClick={() => setIn("time", { lastReviewed: today })}>Mark reviewed today</Button>
    </>
  );
}

function RelationshipsTab({ d, run }: { d: Draft; run: Run }) {
  const { view, act, go } = useModel();
  const [kind, setKind] = useState<ModelLinkKind>("related_to");
  const [to, setTo] = useState("");
  const out = view.model.links.filter((l) => l.src === d.id);
  const inc = view.model.links.filter((l) => l.dst === d.id);
  const group = (ls: typeof out, side: "dst" | "src") => [...new Set(ls.map((l) => l.kind))].map((k) => ({ k, ls: ls.filter((l) => l.kind === k).map((l) => ({ id: l[side], l })) }));
  const List = ({ title, groups, side }: { title: string; groups: ReturnType<typeof group>; side: "dst" | "src" }) => (
    <section>
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {groups.length ? groups.map((g) => (
        <div key={g.k} className="mt-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{g.k.replace(/_/g, " ")}</div>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {g.ls.map(({ id, l }) => (
              <li key={id} className="inline-flex items-center gap-1 rounded-full border border-paper-line bg-white pl-3 text-sm">
                <button onClick={() => go({ item: id })} className="text-ink hover:underline">{nameOf(view, id)}</button>
                <button aria-label={`Remove ${g.k.replace(/_/g, " ")} ${nameOf(view, id)}`} onClick={() => run(() => act([{ type: "unlink", src: l.src, dst: l.dst, kind: l.kind }], "Removed a relationship"))} className="grid h-8 w-8 place-items-center rounded-full text-ink-soft hover:bg-bad-soft hover:text-bad"><Icon name="x" className="h-3.5 w-3.5" /></button>
              </li>
            ))}
          </ul>
        </div>
      )) : <p className="mt-1 text-sm text-ink-soft">None.</p>}
      {side === "dst" && null}
    </section>
  );
  return (
    <>
      <List title="This item →" groups={group(out, "dst")} side="dst" />
      <List title="→ This item" groups={group(inc, "src")} side="src" />
      <fieldset className="rounded-xl border border-paper-line bg-white p-4">
        <legend className="px-1 text-sm font-semibold text-ink">Add a relationship</legend>
        <div className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
          <Select label="Kind" value={kind} onChange={(v) => setKind(v as ModelLinkKind)} options={LINK_KINDS.map((k) => ({ value: k, label: k.replace(/_/g, " ") }))} />
          <Select label="To" value={to} onChange={setTo} options={[{ value: "", label: "Choose an item…" }, ...view.model.items.filter((i) => i.id !== d.id && i.status !== "superseded").map((i) => ({ value: i.id, label: `${i.name} (${familyOf(i.family).singular})` }))]} />
          <Button variant="secondary" disabled={!to} onClick={() => run(async () => { const r = await act([{ type: "link", src: d.id, dst: to, kind }], "Added a relationship"); setTo(""); return r; })}>Add</Button>
        </div>
      </fieldset>
      <button onClick={() => go({ view: "relationships", item: null, family: d.id })} className="text-sm font-medium text-brand-deep hover:underline">Open in the relationship explorer →</button>
    </>
  );
}

function UsageTab({ d, setIn }: { d: Draft; setIn: SetIn }) {
  const u = d.usage ?? {};
  return (
    <>
      <section>
        <h3 className="text-sm font-semibold text-ink">Questions that need it</h3>
        {u.questions?.length ? <ul className="mt-1 list-disc pl-5 text-sm text-ink">{u.questions.map((q) => <li key={q}>{q}</li>)}</ul> : <p className="mt-1 text-sm text-ink-soft">None of your Step 1 questions depends on it.</p>}
      </section>
      <div className="grid gap-3 sm:grid-cols-2">
        <ListField label="Search terms" value={u.searchTerms} onChange={(v) => setIn("usage", { searchTerms: v })} />
        <ListField label="Always retrieve with (item ids)" value={u.retrieveWith} onChange={(v) => setIn("usage", { retrieveWith: v })} />
        <ListField label="Apply when" value={u.applyWhen} onChange={(v) => setIn("usage", { applyWhen: v })} />
        <ListField label="Ignore when" value={u.ignoreWhen} onChange={(v) => setIn("usage", { ignoreWhen: v })} />
        <ListField label="Ask a clarifying question when" value={u.clarifyWhen} onChange={(v) => setIn("usage", { clarifyWhen: v })} />
        <ListField label="Abstain when" value={u.abstainWhen} onChange={(v) => setIn("usage", { abstainWhen: v })} />
        <Field label="Expected answer format" value={u.answerFormat ?? ""} onChange={(v) => setIn("usage", { answerFormat: v || undefined })} />
        <label className="inline-flex items-center gap-2 self-end text-sm text-ink"><input type="checkbox" checked={!!u.citation} onChange={(e) => setIn("usage", { citation: e.target.checked })} className="accent-brand" /> Answers must cite this</label>
      </div>
    </>
  );
}

function HistoryTab({ d, setIn }: { d: Draft; setIn: SetIn }) {
  const [rows, setRows] = useState<{ source: string; actor: string | null; reason: string | null; at: string; before: ContextItem | null; after: ContextItem | null }[] | null>(null);
  useEffect(() => {
    api<typeof rows>(`/api/model?history=${encodeURIComponent(d.id)}`).then(setRows, () => setRows([]));
  }, [d.id, d.version]);
  const changed = (a: ContextItem | null, b: ContextItem | null) => (!a ? ["created"] : !b ? ["removed"] : Object.keys({ ...a, ...b }).filter((k) => !["version", "origins"].includes(k) && JSON.stringify((a as unknown as Record<string, unknown>)[k]) !== JSON.stringify((b as unknown as Record<string, unknown>)[k])));
  const l = d.learning ?? {};
  return (
    <>
      <section>
        <h3 className="text-sm font-semibold text-ink">Change history <span className="font-normal text-ink-soft">(version {d.version})</span></h3>
        {!rows ? <Spinner /> : rows.length ? (
          <ol className="mt-2 space-y-2">
            {rows.map((r, i) => (
              <li key={i} className="rounded-xl border border-paper-line bg-white px-3 py-2 text-sm">
                <div className="flex flex-wrap justify-between gap-2"><span className="font-medium text-ink">{r.reason ?? "Changed"}</span><span className="text-xs text-ink-soft">{String(r.at).slice(0, 16).replace("T", " ")}</span></div>
                <div className="text-xs text-ink-soft">{r.actor ?? "—"} · via {r.source} · {changed(r.before, r.after).join(", ")}</div>
              </li>
            ))}
          </ol>
        ) : <p className="mt-1 text-sm text-ink-soft">No changes since it was drafted from the template and Step 1.</p>}
      </section>
      <div className="grid gap-3 sm:grid-cols-2">
        <ListField label="Open questions" value={l.openQuestions} onChange={(v) => setIn("learning", { openQuestions: v })} />
        <ListField label="Feedback & corrections" value={l.feedback} onChange={(v) => setIn("learning", { feedback: v })} />
        <ListField label="Observed patterns" value={l.patterns} onChange={(v) => setIn("learning", { patterns: v })} />
        <ListField label="Review triggers" value={l.reviewTriggers} onChange={(v) => setIn("learning", { reviewTriggers: v })} hint="E.g. a new memo on this topic. One per line." />
      </div>
    </>
  );
}
