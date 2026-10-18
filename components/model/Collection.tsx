"use client";
import { useEffect, useMemo, useState } from "react";
import { Button, ErrorNote } from "@/components/ui";
import { FAMILIES, familyOf } from "@/lib/model/types";
import { attentionFor, Empty, Field, FamilyIcon, ItemRow, ORIGIN_LABEL, Select, useModel } from "./shared";

/** Every item of a family (or of an origin), searchable and filterable; each row opens the item. */
export function Collection({ family, origin }: { family: string | null; origin: string | null }) {
  const { view, go, act } = useModel();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [crit, setCrit] = useState("all");
  const [attention, setAttention] = useState(false);
  const [required, setRequired] = useState(false);
  const [topic, setTopic] = useState("all");
  const [shown, setShown] = useState(60);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [error, setError] = useState<unknown>(null);
  const f = family ? familyOf(family) : null;

  const items = useMemo(() => view.model.items.filter((i) =>
    (!family || i.family === family) && (!origin || i.origins.some((o) => o.kind === origin)) &&
    (status === "all" ? i.status !== "superseded" : i.status === status) && (crit === "all" || i.criticality === crit) &&
    (!attention || attentionFor(view, i.id).length > 0) && (!required || i.required) && (topic === "all" || i.classification?.topic === topic) &&
    (!q || `${i.name} ${i.label ?? ""} ${i.id} ${i.description ?? ""} ${i.meaning?.definition ?? ""} ${(i.meaning?.synonyms ?? []).join(" ")}`.toLowerCase().includes(q.toLowerCase())),
  ), [view, family, origin, q, status, crit, attention, required, topic]);
  const topics = useMemo(() => [...new Set(view.model.items.filter((i) => !family || i.family === family).map((i) => i.classification?.topic).filter(Boolean) as string[])].sort(), [view, family]);
  useEffect(() => setShown(60), [family, origin, q, status, crit, attention, required, topic]);

  const add = async () => {
    setError(null);
    try {
      await act([{ type: "add_item", item: { family: family!, name, ...(family === "concept" ? { meaning: desc ? { definition: desc } : undefined } : { description: desc || undefined }) } }], `Added in Step 2`);
      setAdding(false), setName(""), setDesc("");
    } catch (e) {
      setError(e);
    }
  };

  return (
    <section aria-labelledby="coll-h">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {f && <FamilyIcon family={f.id} size="lg" />}
        <div className="min-w-0 flex-1">
          <h2 id="coll-h" className="font-serif text-2xl font-semibold text-ink">{f ? f.label : `From: ${ORIGIN_LABEL[origin ?? ""] ?? "everything"}`}</h2>
          <p className="text-sm text-ink-soft">{f ? f.blurb : "Every item with this origin, across all families."}</p>
        </div>
        {family && <Button variant="secondary" onClick={() => setAdding((a) => !a)} aria-expanded={adding}>+ Add {f!.singular.toLowerCase()}</Button>}
      </div>
      {adding && (
        <div className="mb-4 grid gap-3 rounded-2xl border border-paper-line bg-white p-4 shadow-card sm:grid-cols-[1fr_2fr_auto] sm:items-end">
          <Field label="Name" value={name} onChange={setName} />
          <Field label={family === "concept" ? "Definition" : "Description"} value={desc} onChange={setDesc} />
          <Button variant="primary" disabled={!name.trim()} onClick={add}>Add</Button>
          <div className="sm:col-span-3"><ErrorNote error={error} /></div>
        </div>
      )}
      <div className="mb-4 grid gap-3 rounded-2xl border border-paper-line bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]">
        <Field label="Search" value={q} onChange={setQ} placeholder="Name, synonym, definition or id" />
        <Select label="Status" value={status} onChange={setStatus} options={[{ value: "all", label: "Current" }, { value: "draft", label: "Draft" }, { value: "active", label: "Active" }, { value: "deprecated", label: "Deprecated" }, { value: "superseded", label: "Superseded" }]} />
        <Select label="Criticality" value={crit} onChange={setCrit} options={[{ value: "all", label: "Any" }, ...["critical", "high", "medium", "low"].map((c) => ({ value: c, label: c[0].toUpperCase() + c.slice(1) }))]} />
        <Select label="Topic" value={topic} onChange={setTopic} options={[{ value: "all", label: "Any" }, ...topics.map((t) => ({ value: t, label: view.topics?.[t] ?? t.replace(/_/g, " ") }))]} />
        <fieldset className="flex flex-col justify-end gap-1 text-sm text-ink">
          <legend className="sr-only">Show only</legend>
          <label className="inline-flex items-center gap-2"><input type="checkbox" checked={attention} onChange={(e) => setAttention(e.target.checked)} className="accent-brand" /> Needs attention</label>
          <label className="inline-flex items-center gap-2"><input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} className="accent-brand" /> Needed by a question</label>
        </fieldset>
      </div>
      {!family && (
        <div className="mb-3 flex flex-wrap gap-2" aria-label="Families">
          {Object.values(FAMILIES).map((x) => <button key={x.id} onClick={() => go({ view: "collection", family: x.id, origin })} className="rounded-full border border-paper-line bg-white px-3 py-1 text-xs font-medium text-ink hover:bg-brand-soft">{x.label}</button>)}
        </div>
      )}
      <p className="mb-2 text-sm text-ink-soft" aria-live="polite">{items.length} {items.length === 1 ? "item" : "items"}</p>
      {items.length ? (
        <ul className="grid gap-2 lg:grid-cols-2">
          {items.slice(0, shown).map((it) => <li key={it.id}><ItemRow it={it} onOpen={() => go({ item: it.id })} /></li>)}
        </ul>
      ) : <Empty>Nothing matches these filters.</Empty>}
      {items.length > shown && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          <span className="text-sm text-ink-soft">Showing {shown} of {items.length}</span>
          <Button variant="secondary" onClick={() => setShown((n) => n + 60)}>Show 60 more</Button>
          <Button variant="ghost" onClick={() => setShown(items.length)}>Show all</Button>
        </div>
      )}
    </section>
  );
}
