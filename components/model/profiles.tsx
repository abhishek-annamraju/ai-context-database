"use client";
/**
 * The body of an item profile, shaped by its family: a concept reads like a glossary entry,
 * a document class shows its anatomy (sections as subclasses), an entity its ID card and
 * attributes, a field its spec and the column names it goes by, a rule its when/then, a
 * metric its formula and what it is built from. View first; Edit turns the same layout into fields.
 */
import { useState, type ReactNode } from "react";
import { Button, cx } from "@/components/ui";
import type { DocSection } from "@/lib/model/sections";
import { familyOf } from "@/lib/model/types";
import { tintAt } from "@/lib/tints";
import type { Draft, SetIn } from "./facets";
import { Field, FamilyIcon, ListField, Select, itemById, useModel } from "./shared";

export interface BodyProps { d: Draft; set: (p: Partial<Draft>) => void; setIn: SetIn; editing: boolean }

export function Block({ title, children, hint, className }: { title: string; children: ReactNode; hint?: string; className?: string }) {
  return (
    <section className={cx("rounded-2xl border border-paper-line bg-white p-5 shadow-card", className)} aria-label={title}>
      <h3 className="font-serif text-lg font-semibold text-ink">{title}</h3>
      {hint && <p className="mt-0.5 text-sm text-ink-soft">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function Chips({ items, tone = "bg-paper-peri text-ink", empty }: { items: (string | undefined)[] | undefined; tone?: string; empty?: string }) {
  const xs = (items ?? []).filter(Boolean) as string[];
  if (!xs.length) return empty ? <p className="text-sm text-ink-soft">{empty}</p> : null;
  return <ul className="flex flex-wrap gap-1.5">{xs.map((x) => <li key={x} className={cx("rounded-full px-2.5 py-1 text-sm font-medium", tone)}>{x}</li>)}</ul>;
}

/** A clickable chip for another model item. */
export function ItemChip({ id, note }: { id: string; note?: string }) {
  const { view, go } = useModel();
  const it = itemById(view, id);
  if (!it) return <span className="rounded-full bg-paper px-2.5 py-1 font-mono text-xs text-ink-soft">{id}</span>;
  const t = tintAt(familyOf(it.family).tint);
  return (
    <button onClick={() => go({ item: id })} className={cx("inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm font-medium transition-colors motion-safe:duration-150 hover:shadow-sm", t.card, t.ink)} title={note}>
      <span aria-hidden className={cx("h-2 w-2 rounded-full", t.tile)} />{it.label ?? it.name}
    </button>
  );
}

const linksOf = (v: ReturnType<typeof useModel>["view"], id: string, kind: string, dir: "out" | "in") => v.model.links.filter((l) => l.kind === kind && (dir === "out" ? l.src === id : l.dst === id)).map((l) => (dir === "out" ? l.dst : l.src));

// ------------------------------------------------------------------ concept
function ConceptBody({ d, setIn, editing }: BodyProps) {
  const m = d.meaning ?? {};
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Block title="Also called" hint="Other words people and systems use for it.">
        {editing ? <div className="grid gap-3 sm:grid-cols-2"><ListField label="Synonyms & aliases" value={m.synonyms} onChange={(v) => setIn("meaning", { synonyms: v })} /><ListField label="Abbreviations" value={m.abbreviations} onChange={(v) => setIn("meaning", { abbreviations: v })} /></div>
          : <div className="space-y-2"><Chips items={m.abbreviations} tone="bg-tint-indigo-ink text-white" /><Chips items={m.synonyms} empty="No other names recorded." /></div>}
      </Block>
      <Block title="This, not that" hint="How to tell it apart.">
        {editing ? <div className="grid gap-3 sm:grid-cols-2"><ListField label="Examples" value={m.examples} onChange={(v) => setIn("meaning", { examples: v })} /><ListField label="Not this" value={m.counterexamples} onChange={(v) => setIn("meaning", { counterexamples: v })} /></div> : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-ok-soft p-3"><div className="text-xs font-semibold uppercase tracking-wide text-tint-teal-ink">✓ This is it</div><ul className="mt-1 space-y-1 text-sm text-ink">{(m.examples ?? []).map((x) => <li key={x}>{x}</li>)}</ul></div>
            <div className="rounded-xl bg-bad-soft p-3"><div className="text-xs font-semibold uppercase tracking-wide text-bad">✗ Not this</div><ul className="mt-1 space-y-1 text-sm text-ink">{(m.counterexamples ?? []).map((x) => <li key={x}>{x}</li>)}</ul></div>
          </div>
        )}
      </Block>
      {(editing || !!m.misunderstandings?.length) && (
        <Block title="Watch out" className="lg:col-span-2">
          {editing ? <ListField label="Common misunderstandings" value={m.misunderstandings} onChange={(v) => setIn("meaning", { misunderstandings: v })} />
            : <ul className="space-y-1.5">{m.misunderstandings!.map((x) => <li key={x} className="flex gap-2 text-sm text-ink"><span aria-hidden className="text-tint-amber-ink">⚠</span>{x}</li>)}</ul>}
        </Block>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ document class
function DocumentBody({ d, setIn, editing }: BodyProps) {
  const secs = ((d.spec?.sections as DocSection[] | undefined) ?? []).filter((s) => typeof s === "object");
  const fresh = Number(d.spec?.freshness_days) || 0;
  const [open, setOpen] = useState<string | null>(secs[0]?.id ?? null);
  const put = (next: DocSection[]) => setIn("spec", { sections: next.map((s, i) => ({ ...s, order: i + 1 })) });
  const upd = (i: number, p: Partial<DocSection>) => put(secs.map((s, j) => (j === i ? { ...s, ...p } : s)));
  const t = tintAt(familyOf("document_class").tint);
  return (
    <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
      <Block title="Anatomy" hint={`${secs.length} sections. Each one is a subclass of the document with its own job.`}>
        {editing ? (
          <div className="space-y-3">
            {secs.map((s, i) => (
              <fieldset key={s.id} className="rounded-xl border border-paper-line p-3">
                <legend className="px-1 text-xs font-semibold text-ink-soft">Section {i + 1}</legend>
                <div className="grid gap-2 sm:grid-cols-[1fr_2fr]">
                  <Field label="Name" value={s.name} onChange={(v) => upd(i, { name: v })} />
                  <Field label="Purpose" value={s.purpose} onChange={(v) => upd(i, { purpose: v })} />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={s.required} onChange={(e) => upd(i, { required: e.target.checked })} className="accent-brand" /> Required</label>
                  <span className="flex-1" />
                  <Button variant="ghost" disabled={i === 0} onClick={() => put([...secs.slice(0, i - 1), s, secs[i - 1], ...secs.slice(i + 1)])} aria-label={`Move ${s.name} up`}>↑</Button>
                  <Button variant="ghost" disabled={i === secs.length - 1} onClick={() => put([...secs.slice(0, i), secs[i + 1], s, ...secs.slice(i + 2)])} aria-label={`Move ${s.name} down`}>↓</Button>
                  <Button variant="ghost" onClick={() => put(secs.filter((_, j) => j !== i))} aria-label={`Remove ${s.name}`}>Remove</Button>
                </div>
              </fieldset>
            ))}
            <Button variant="secondary" onClick={() => put([...secs, { id: `${d.id}#section_${secs.length + 1}`, name: "New section", purpose: "What this section is for.", contains: ["narrative"], states: [], required: false, order: secs.length + 1 }])}>+ Add section</Button>
          </div>
        ) : (
          <div className={cx("rounded-xl border-2 bg-white", t.card.split(" ").find((c) => c.startsWith("border-")))}>
            <div className={cx("flex items-center gap-2 rounded-t-[10px] px-4 py-2", t.card)}>
              <FamilyIcon family="document_class" size="sm" />
              <span className={cx("font-semibold", t.ink)}>{d.name}</span>
            </div>
            <ol className="relative px-4 py-3">
              {secs.map((s, i) => {
                const on = open === s.id;
                return (
                  <li key={s.id} className="relative pl-10">
                    {i < secs.length - 1 && <span aria-hidden className="absolute left-[15px] top-8 h-[calc(100%-1rem)] w-0.5 bg-paper-line" />}
                    <span aria-hidden className={cx("absolute left-0 top-1.5 grid h-8 w-8 place-items-center rounded-full text-sm font-bold", on ? t.tile : "bg-paper-peri text-ink")}>{i + 1}</span>
                    <button onClick={() => setOpen(on ? null : s.id)} aria-expanded={on} className="flex w-full items-start justify-between gap-2 rounded-lg py-2 text-left hover:bg-paper">
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-1.5 font-semibold text-ink">{s.name}{s.required && <span className="rounded-md bg-tint-indigo-soft px-1.5 py-0.5 text-[11px] font-semibold text-tint-indigo-ink">required</span>}</span>
                        <span className={cx("block text-sm text-ink-soft", !on && "line-clamp-1")}>{s.purpose}</span>
                      </span>
                      <span aria-hidden className={cx("mt-1 text-ink-soft motion-safe:transition-transform motion-safe:duration-200", on && "rotate-90")}>›</span>
                    </button>
                    {on && (
                      <div className="mb-3 space-y-2 animate-stage-in">
                        <div className="flex flex-wrap items-center gap-1.5"><span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Holds</span>{s.contains.map((c) => <span key={c} className="rounded-md bg-paper px-2 py-0.5 text-xs text-ink">{c}</span>)}</div>
                        {s.states.length > 0 && <div className="flex flex-wrap items-center gap-1.5"><span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">States</span>{s.states.map((x) => <ItemChip key={x} id={x} />)}</div>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </Block>
      <div className="space-y-4">
        <Block title="Freshness">
          {editing ? <Field label="Refreshed every (days)" type="number" value={fresh ? String(fresh) : ""} onChange={(v) => setIn("spec", { freshness_days: v ? Number(v) : undefined })} /> : (
            <>
              <div className="text-2xl font-semibold text-ink">{fresh ? (fresh === 1 ? "Daily" : `Every ${fresh} days`) : "When it changes"}</div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-paper-peri" aria-hidden><div className={cx("h-full rounded-full", t.tile)} style={{ width: `${fresh ? Math.max(6, 100 - Math.min(100, (fresh / 365) * 100)) : 10}%` }} /></div>
              <p className="mt-1 text-xs text-ink-soft">Older copies are history; the latest approved revision is the authority.</p>
            </>
          )}
        </Block>
        <Block title="Also known as">
          {editing ? <ListField label="Other names" value={d.meaning?.synonyms} onChange={(v) => setIn("meaning", { synonyms: v })} /> : <Chips items={[...(d.meaning?.abbreviations ?? []), ...(d.meaning?.synonyms ?? [])]} empty="No other names." />}
        </Block>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ entity
function EntityBody({ d, setIn, editing }: BodyProps) {
  const { view, go } = useModel();
  const pattern = typeof d.spec?.id_pattern === "string" ? d.spec.id_pattern : "";
  const [test, setTest] = useState(String(d.spec?.example ?? ""));
  let ok: boolean | null = null;
  try { ok = pattern && test ? new RegExp(`^(?:${pattern})$`).test(test) : null; } catch { ok = false; }
  const attrs = view.model.items.filter((i) => i.family === "field" && i.spec?.entity === d.id);
  const parents = linksOf(view, d.id, "part_of", "out"), children = linksOf(view, d.id, "part_of", "in").filter((x) => itemById(view, x)?.family === "entity");
  const t = tintAt(familyOf("entity").tint);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Block title="Identity" hint="How one record is identified.">
        {editing ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="ID pattern (regular expression)" value={pattern} onChange={(v) => setIn("spec", { id_pattern: v || undefined })} />
            <Field label="Example ID" value={String(d.spec?.example ?? "")} onChange={(v) => setIn("spec", { example: v || undefined })} />
            <Field label="Main table" value={String(d.spec?.table ?? "")} onChange={(v) => setIn("spec", { table: v || undefined })} />
          </div>
        ) : (
          <div className={cx("relative overflow-hidden rounded-2xl border-2 p-4", t.card)}>
            <div aria-hidden className={cx("absolute -right-6 -top-6 h-24 w-24 rounded-full opacity-20", t.tile)} />
            <div className={cx("text-xs font-semibold uppercase tracking-widest", t.ink)}>{d.name} ID</div>
            <div className="mt-1 font-mono text-3xl font-bold tracking-wide text-ink">{String(d.spec?.example ?? "—")}</div>
            <div className="mt-2 text-sm text-ink">Format <code className="rounded bg-white/80 px-1.5 py-0.5 text-xs">{pattern || "not set"}</code>{d.spec?.table ? <> · table <code className="rounded bg-white/80 px-1.5 py-0.5 text-xs">{String(d.spec.table)}</code></> : null}</div>
          </div>
        )}
        {pattern && (
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div className="w-48"><Field label="Try an ID" value={test} onChange={setTest} /></div>
            <span className={cx("min-h-[40px] content-center text-sm font-semibold", ok ? "text-tint-teal-ink" : "text-bad")} aria-live="polite">{ok === null ? "" : ok ? "✓ Valid ID" : "✗ Doesn't match"}</span>
          </div>
        )}
      </Block>
      <Block title="Where it sits" hint="What it belongs to and what belongs to it.">
        {parents.length || children.length ? (
          <div className="flex flex-col items-center gap-2 text-center">
            {parents.length > 0 && <><div className="flex flex-wrap justify-center gap-1.5">{parents.map((p) => <ItemChip key={p} id={p} />)}</div><span aria-hidden className="text-ink-soft">↑ part of</span></>}
            <span className={cx("rounded-xl px-4 py-2 font-semibold", t.tile)}>{d.name}</span>
            {children.length > 0 && <><span aria-hidden className="text-ink-soft">↑ part of</span><div className="flex flex-wrap justify-center gap-1.5">{children.slice(0, 12).map((c) => <ItemChip key={c} id={c} />)}</div></>}
          </div>
        ) : <p className="text-sm text-ink-soft">Stands on its own: no parent or child entities recorded.</p>}
      </Block>
      <Block title={`Attributes (${attrs.length})`} hint="The standard fields recorded for each one." className="lg:col-span-2">
        {attrs.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead><tr className="border-b border-paper-line text-xs uppercase tracking-wide text-ink-soft"><th className="py-2 pr-3 font-semibold">Field</th><th className="py-2 pr-3 font-semibold">Type</th><th className="py-2 pr-3 font-semibold">Unit</th><th className="py-2 font-semibold">Example</th></tr></thead>
              <tbody>{attrs.slice(0, 40).map((f) => (
                <tr key={f.id} className="border-b border-paper-line last:border-0">
                  <td className="py-1.5 pr-3"><button onClick={() => go({ item: f.id })} className="font-mono text-ink hover:underline">{f.name}</button></td>
                  <td className="py-1.5 pr-3 text-ink">{String(f.spec?.type ?? "")}</td><td className="py-1.5 pr-3 text-ink">{String(f.spec?.unit ?? "")}</td><td className="py-1.5 font-mono text-xs text-ink-soft">{String(f.spec?.example ?? "")}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p className="text-sm text-ink-soft">No standard fields point at this entity yet.</p>}
      </Block>
    </div>
  );
}

// ------------------------------------------------------------------ field
function FieldBody({ d, setIn, editing }: BodyProps) {
  const s = d.spec ?? {};
  const alts = (s.alternatives as string[] | undefined) ?? [];
  const values = (s.allowed_values as string[] | undefined) ?? [];
  const t = tintAt(familyOf("field").tint);
  if (editing) return (
    <Block title="Specification">
      <div className="grid gap-3 sm:grid-cols-3">
        <Select label="Type" value={String(s.type ?? "text")} onChange={(v) => setIn("spec", { type: v })} options={["number", "integer", "text", "date", "timestamp", "boolean", "category", "currency", "percent", "id"].map((x) => ({ value: x, label: x }))} />
        <Field label="Unit" value={String(s.unit ?? "")} onChange={(v) => setIn("spec", { unit: v || undefined })} />
        <Field label="Example value" value={String(s.example ?? "")} onChange={(v) => setIn("spec", { example: v || undefined })} />
        <ListField label="Allowed values" value={values} onChange={(v) => setIn("spec", { allowed_values: v })} />
        <ListField label="Also known as (column names)" value={alts} onChange={(v) => setIn("spec", { alternatives: v, columns: v.map((x) => x.split(" ")[0]) })} />
      </div>
    </Block>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Block title="Specification">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[["Type", s.type], ["Unit", s.unit || "—"], ["Example", s.example ?? "—"]].map(([k, v]) => (
            <div key={String(k)} className="rounded-xl bg-paper p-3"><dt className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{String(k)}</dt><dd className="mt-0.5 break-words font-mono text-lg font-semibold text-ink">{String(v ?? "—")}</dd></div>
          ))}
          <div className="rounded-xl bg-paper p-3"><dt className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Belongs to</dt><dd className="mt-1">{typeof s.entity === "string" ? <ItemChip id={s.entity} /> : "—"}</dd></div>
        </dl>
        {values.length > 0 && <div className="mt-3"><div className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-soft">Allowed values</div><Chips items={values} tone={cx(t.card, t.ink, "border")} /></div>}
      </Block>
      <Block title="Column names it goes by" hint="Source columns that map to this standard field.">
        {alts.length ? (
          <ul className="space-y-2">
            {alts.map((a) => (
              <li key={a} className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg border border-paper-line bg-paper px-2 py-1.5 text-sm text-ink">{a}</code>
                <span aria-hidden className="text-ink-soft">→</span>
                <code className={cx("min-w-0 flex-1 truncate rounded-lg px-2 py-1.5 text-sm font-semibold", t.tile)}>{d.name}{a.includes("(") ? " ⇄ converted" : ""}</code>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-ink-soft">Only known by its standard name so far. Sources in Step 3 may reveal others.</p>}
      </Block>
    </div>
  );
}

// ------------------------------------------------------------------ rule
export function whenThen(statement: string): { when: string; then: string } | null {
  const m = statement.match(/^(?:if|when|whenever|where|for|once|before|after|unless)\s+(.{6,}?),\s*(?:then\s+)?(.{6,})$/i);
  return m ? { when: m[1], then: m[2].charAt(0).toUpperCase() + m[2].slice(1) } : null;
}
function RuleBody({ d, setIn, editing }: BodyProps) {
  const { view } = useModel();
  const statement = String(d.spec?.statement ?? "");
  const wt = whenThen(statement);
  const applies = linksOf(view, d.id, "applies_to", "out");
  if (editing) return (
    <Block title="The rule">
      <div className="grid gap-3">
        <Field label="Statement" multiline value={statement} onChange={(v) => setIn("spec", { statement: v })} hint='Tip: "When …, …" reads as a condition and an action.' />
        <Field label="Why it exists" multiline value={String(d.spec?.rationale ?? "")} onChange={(v) => setIn("spec", { rationale: v || undefined })} />
        <ListField label="Assumptions" value={d.meaning?.assumptions} onChange={(v) => setIn("meaning", { assumptions: v })} />
        <ListField label="Pitfalls" value={d.meaning?.misunderstandings} onChange={(v) => setIn("meaning", { misunderstandings: v })} />
      </div>
    </Block>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
      <Block title="The rule">
        {wt ? (
          <div className="grid gap-2 sm:grid-cols-[auto_1fr] sm:items-stretch">
            <div className="rounded-xl bg-tint-amber-soft px-3 py-2 text-xs font-bold uppercase tracking-wide text-tint-amber-ink sm:grid sm:place-items-center">When</div>
            <p className="rounded-xl border border-tint-amber-line px-3 py-2 text-ink">{wt.when}</p>
            <div className="rounded-xl bg-tint-amber-solid px-3 py-2 text-xs font-bold uppercase tracking-wide text-white sm:grid sm:place-items-center">Then</div>
            <p className="rounded-xl border border-tint-amber-line px-3 py-2 font-medium text-ink">{wt.then}</p>
          </div>
        ) : <p className="rounded-xl border-l-4 border-tint-amber-solid bg-tint-amber-soft px-4 py-3 text-lg text-ink">{statement}</p>}
        {!!d.spec?.rationale && <p className="mt-3 text-sm text-ink"><span className="font-semibold">Why: </span>{String(d.spec.rationale)}</p>}
      </Block>
      <div className="space-y-4">
        <Block title="Applies to">{applies.length ? <div className="flex flex-wrap gap-1.5">{applies.map((a) => <ItemChip key={a} id={a} />)}</div> : <p className="text-sm text-ink-soft">Applies wherever its topic comes up.</p>}</Block>
        {!!d.meaning?.misunderstandings?.length && <Block title="Pitfalls"><ul className="space-y-1.5">{d.meaning.misunderstandings.map((x) => <li key={x} className="flex gap-2 text-sm text-ink"><span aria-hidden className="text-tint-amber-ink">⚠</span>{x}</li>)}</ul></Block>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ metric
const DIR: Record<string, { icon: string; label: string }> = { higher_is_better: { icon: "↑", label: "Higher is better" }, lower_is_better: { icon: "↓", label: "Lower is better" }, target_band: { icon: "◎", label: "Best inside a target band" } };
function DepTree({ id, depth = 0, seen = new Set<string>() }: { id: string; depth?: number; seen?: Set<string> }) {
  const { view } = useModel();
  const it = itemById(view, id);
  const deps = ((it?.spec?.depends_on as string[] | undefined) ?? []).filter((x) => !seen.has(x));
  if (!deps.length || depth > 1) return null;
  for (const x of deps) seen.add(x);
  return (
    <ul className={cx("flex flex-wrap justify-center gap-3", depth === 0 ? "mt-0" : "mt-2")}>
      {deps.map((x) => (
        <li key={x} className="relative flex flex-col items-center pt-4">
          <span aria-hidden className="absolute top-0 h-4 w-0.5 bg-paper-edge" />
          <ItemChip id={x} />
          <DepTree id={x} depth={depth + 1} seen={seen} />
        </li>
      ))}
    </ul>
  );
}
function MetricBody({ d, setIn, editing }: BodyProps) {
  const s = d.spec ?? {};
  const dir = DIR[String(s.direction ?? "")];
  const t = tintAt(familyOf("metric").tint);
  if (editing) return (
    <Block title="Calculation">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Formula" value={String(s.formula ?? "")} onChange={(v) => setIn("spec", { formula: v })} /></div>
        <Field label="Grain (one value per…)" value={String(s.grain ?? "")} onChange={(v) => setIn("spec", { grain: v || undefined })} />
        <Field label="Unit" value={String(s.unit ?? "")} onChange={(v) => setIn("spec", { unit: v || undefined })} />
        <Select label="Direction" value={String(s.direction ?? "")} onChange={(v) => setIn("spec", { direction: v || undefined })} options={[{ value: "", label: "Not set" }, ...Object.entries(DIR).map(([k, v]) => ({ value: k, label: v.label }))]} />
        <ListField label="Built from (item ids)" value={s.depends_on as string[] | undefined} onChange={(v) => setIn("spec", { depends_on: v })} />
        <ListField label="Pitfalls" value={d.meaning?.misunderstandings} onChange={(v) => setIn("meaning", { misunderstandings: v })} />
      </div>
    </Block>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Block title="Calculation">
        <div className={cx("rounded-2xl border-2 p-4 text-center", t.card)}>
          <div className={cx("text-xs font-semibold uppercase tracking-widest", t.ink)}>{d.name}{s.unit ? ` (${s.unit})` : ""}</div>
          <div className="mt-1 font-mono text-xl font-semibold text-ink sm:text-2xl">= {String(s.formula ?? "")}</div>
          <div className="mt-3 flex flex-wrap justify-center gap-2 text-sm">
            {!!s.grain && <span className="rounded-full bg-white px-3 py-1 font-medium text-ink">per {String(s.grain)}</span>}
            {dir && <span className="rounded-full bg-white px-3 py-1 font-medium text-ink"><span aria-hidden className={t.ink}>{dir.icon}</span> {dir.label}</span>}
          </div>
        </div>
        {((s.depends_on as string[] | undefined) ?? []).length > 0 && (
          <div className="mt-4">
            <div className="text-center text-xs font-semibold uppercase tracking-wide text-ink-soft">Built from</div>
            <DepTree id={d.id} />
          </div>
        )}
      </Block>
      <div className="space-y-4">
        {!!d.meaning?.misunderstandings?.length && <Block title="Pitfalls"><ul className="space-y-1.5">{d.meaning.misunderstandings.map((x) => <li key={x} className="flex gap-2 text-sm text-ink"><span aria-hidden className="text-tint-amber-ink">⚠</span>{x}</li>)}</ul></Block>}
        {!!d.meaning?.assumptions?.length && <Block title="Assumes"><ul className="list-disc space-y-1 pl-5 text-sm text-ink">{d.meaning.assumptions.map((x) => <li key={x}>{x}</li>)}</ul></Block>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ process & role
function ProcessBody({ d, setIn, editing }: BodyProps) {
  const states = (d.spec?.states as string[] | undefined) ?? [];
  return (
    <Block title="Lifecycle" hint="The states a record moves through.">
      {editing ? <ListField label="States, in order" value={states} onChange={(v) => setIn("spec", { states: v })} /> : (
        <ol className="flex flex-wrap items-center gap-2">
          {states.map((s, i) => <li key={s} className="flex items-center gap-2"><span className="rounded-full bg-tint-cyan-soft px-3 py-1.5 text-sm font-semibold text-tint-cyan-ink">{i + 1}. {s}</span>{i < states.length - 1 && <span aria-hidden className="text-ink-soft">→</span>}</li>)}
        </ol>
      )}
    </Block>
  );
}
function RoleBody({ d }: BodyProps) {
  const { view } = useModel();
  const owned = view.model.items.filter((i) => i.owner === d.name);
  return <Block title={`Owns ${owned.length} items`} hint="Accountable for keeping them right and approving changes."><div className="flex flex-wrap gap-1.5">{owned.slice(0, 24).map((i) => <ItemChip key={i.id} id={i.id} />)}</div></Block>;
}

const BODIES: Record<string, (p: BodyProps) => JSX.Element> = { concept: ConceptBody, document_class: DocumentBody, entity: EntityBody, field: FieldBody, rule: RuleBody, metric: MetricBody, process: ProcessBody, role: RoleBody };
export function FamilyBody(p: BodyProps) {
  const Body = BODIES[p.d.family] ?? ConceptBody;
  return <Body {...p} />;
}
