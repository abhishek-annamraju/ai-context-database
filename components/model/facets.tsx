"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { Button, Spinner, cx } from "@/components/ui";
import { api } from "@/lib/client/api";
import { LINK_KINDS, familyOf, type Alternative, type ContextItem, type ModelLinkKind } from "@/lib/model/types";
import { Empty, Field, ListField, Pill, SEV_TONE, Select, nameOf, useModel } from "./shared";

/**
 * Editors for the dimensions every item can carry (meanings, scope, evidence, time,
 * relationships, usage, history). The item profile shows them as progressive sections.
 */
export type Draft = ContextItem;

export type SetIn = <K extends keyof Draft>(k: K, patch: Partial<NonNullable<Draft[K]>>) => void;
export type Run = (fn: () => Promise<string[]>) => Promise<void>;

export function AlternativesTab({ d, setIn, run }: { d: Draft; setIn: SetIn; run: Run }) {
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

export function ScopeTab({ d, setIn }: { d: Draft; setIn: SetIn }) {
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

export function EvidenceTab({ d, set, setIn }: { d: Draft; set: (p: Partial<Draft>) => void; setIn: SetIn }) {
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

export function TimeTab({ d, setIn }: { d: Draft; setIn: SetIn }) {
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

export function RelationshipsTab({ d, run }: { d: Draft; run: Run }) {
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

export function UsageTab({ d, setIn }: { d: Draft; setIn: SetIn }) {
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

export function HistoryTab({ d, setIn }: { d: Draft; setIn: SetIn }) {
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
