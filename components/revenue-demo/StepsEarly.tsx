"use client";
/** Steps 1 to 4 of /revenue-gtm-demo: Discover, Context database, Sources, Tag & extract. */
import { useMemo, useState } from "react";
import { GlowGraph } from "@/components/GlowGraph";
import type { Book } from "@/lib/demos/revenue/book";
import { SOURCES } from "@/lib/demos/revenue/data";
import { meaningChoices } from "@/lib/demos/revenue/glossary";
import type { RevenueKB } from "@/lib/demos/revenue/kb";
import type { Role } from "@/lib/demos/revenue/roles";
import { day } from "@/lib/demos/revenue/rules";
import { catalog, facts, knowledgeGraph, sourceRows } from "@/lib/demos/revenue/steps";
import { PersonaPicker } from "./PersonaPicker";
import { Chip, Cites, Panel, Trust, cx } from "./parts";

export type Meanings = Record<"arr" | "commit" | "bookings", string>;

// ------------------------------------------------------------------ Step 1
export function StepDiscover({ kb, persona, onPersona, meanings, onMeaning }: { kb: RevenueKB; persona: Role; onPersona: (r: Role) => void; meanings: Meanings; onMeaning: (k: keyof Meanings, id: string) => void }) {
  const choices = meaningChoices(kb.data);
  return (
    <div className="space-y-4">
      <Panel title="Your business">
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink">
          <Chip tone="indigo">Industry: B2B SaaS sales</Chip>
          <Chip tone="cyan">Company: Keyline Identity (fictional)</Chip>
          <Chip tone="teal">Moment: Q3 forecast week, {day(kb.data.asOf)}</Chip>
        </div>
        <p className="mt-2 text-sm text-ink-soft">Keyline sells identity and login software. The forecast call is on Thursday, and the board pre-read is due on Monday.</p>
      </Panel>
      <Panel title="Who is asking?"><PersonaPicker value={persona} onChange={onPersona} label="Pick a persona" /></Panel>
      <Panel title="What do your words mean?">
        <p className="mb-3 text-sm text-ink-soft">Pick the meaning you use. The assistant checks it against what your company has approved.</p>
        <div className="grid gap-3 lg:grid-cols-3">
          {choices.map((c) => {
            const picked = c.options.find((o) => o.id === meanings[c.key]);
            const approved = c.options.find((o) => o.status === "approved");
            return (
              <fieldset key={c.key} className="min-w-0 rounded-xl border border-paper-line bg-paper p-3">
                <legend className="px-1 text-sm font-semibold text-ink">{c.term} <span className={cx("ml-1 rounded-full px-2 py-0.5 text-[11px]", c.status === "approved" ? "bg-ok-soft text-tint-teal-ink" : "bg-warn-soft text-warn")}>{c.status === "approved" ? "Approved" : "Two meanings in use"}</span></legend>
                <div className="space-y-2">
                  {c.options.map((o) => (
                    <label key={o.id} className={cx("flex min-h-[44px] cursor-pointer gap-2 rounded-lg border px-2.5 py-2 text-sm focus-within:outline focus-within:outline-2 focus-within:outline-brand", meanings[c.key] === o.id ? "border-brand bg-white" : "border-paper-line bg-white/60")}>
                      <input type="radio" name={`meaning-${c.key}`} checked={meanings[c.key] === o.id} onChange={() => onMeaning(c.key, o.id)} className="mt-1 accent-brand" />
                      <span className="min-w-0"><span className="block text-ink">{o.text}</span><span className="text-xs text-ink-soft">{o.team} · {o.owner} · {o.status}</span></span>
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-xs text-ink-soft" aria-live="polite">
                  {c.status === "conflict" ? `Not settled. Answers show both numbers until ${c.options[0].owner} approves one (Step 7).`
                    : picked && picked.status !== "approved" ? `Your company retired this meaning. Answers use the approved one: “${approved?.text}”`
                      : "This matches the approved meaning."}
                </p>
              </fieldset>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}

// ------------------------------------------------------------------ Step 2
export function StepModel({ kb }: { kb: RevenueKB }) {
  const c = useMemo(() => catalog(kb), [kb]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title={`Concepts (${c.concepts.length})`}>
        <ul className="space-y-1.5">{c.concepts.map((x) => <li key={x.name} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-paper px-3 py-2 text-sm"><span className="font-semibold text-ink">{x.name}</span><span className={cx("rounded-full px-2 py-0.5 text-[11px] font-semibold", x.status === "approved" ? "bg-ok-soft text-tint-teal-ink" : "bg-warn-soft text-warn")}>{x.status === "approved" ? "Approved" : `In conflict: ${x.definitions} meanings`}</span></li>)}</ul>
      </Panel>
      <Panel title="Entities">
        <ul className="grid gap-2 sm:grid-cols-2">{c.entities.map((e) => <li key={e.name} className="rounded-lg bg-paper px-3 py-2"><span className="font-serif text-2xl font-semibold text-ink">{e.count}</span> <span className="text-sm font-semibold text-ink">{e.name}{e.count === 1 ? "" : "s"}</span><p className="text-xs text-ink-soft">{e.examples.join(", ")}</p></li>)}</ul>
      </Panel>
      <Panel title={`Rules (${c.rules.length})`}>
        <ul className="space-y-1.5">{c.rules.map((r) => <li key={r.id} className="rounded-lg bg-paper px-3 py-2 text-sm"><span className="font-semibold text-ink">{r.id} {r.title}.</span> <span className="text-ink-soft">{r.text}</span> <span className="block text-xs text-ink-faint">Owner: {r.owner}</span></li>)}</ul>
      </Panel>
      <div className="space-y-4">
        <Panel title="Metrics">
          <ul className="space-y-1.5">{c.metrics.map((m) => <li key={m.name} className="rounded-lg bg-paper px-3 py-2 text-sm"><span className="font-semibold text-ink">{m.name}:</span> <span className="text-ink-soft">{m.basis}</span><Cites cites={[m.cite]} label="Source" /></li>)}</ul>
        </Panel>
        <Panel title="Versions">
          <ul className="space-y-1 text-sm">{c.versions.map((v, i) => <li key={i} className="flex flex-wrap justify-between gap-2 border-b border-paper-line py-1 last:border-0"><span className="text-ink">{v.what}</span><span className="text-ink-soft">{v.version}</span></li>)}</ul>
        </Panel>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Step 3
export function StepSources({ kb }: { kb: RevenueKB }) {
  const rows = useMemo(() => sourceRows(kb, SOURCES), [kb]);
  return (
    <div>
      <p className="mb-3 text-sm text-ink-soft">{rows.length} sources, {kb.passages.length} passages. Emails, call transcripts and Slack go through the PII scrubber first: {kb.pii.total} items removed.</p>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Sources">
        {rows.map((s) => {
          const tone = s.days <= 7 ? "bg-ok-soft text-tint-teal-ink" : s.days <= 30 ? "bg-brand-soft text-brand-deep" : "bg-warn-soft text-warn";
          return (
            <li key={s.id} className="min-w-0 rounded-2xl border border-paper-line bg-white p-4 shadow-card">
              <div className="flex items-start gap-3">
                <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-paper text-xl">{s.icon}</span>
                <div className="min-w-0">
                  <h3 className="font-semibold text-ink">{s.title}</h3>
                  <p className="text-xs text-ink-soft">{s.system} · Owner: {s.owner}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                <span className={cx("rounded-full px-2 py-0.5", tone)}>Updated {day(s.updated)} ({s.days === 0 ? "today" : `${s.days} day${s.days === 1 ? "" : "s"} ago`})</span>
                <span className="rounded-full bg-paper-peri px-2 py-0.5 text-ink">{s.passages} passages</span>
                {s.scrubbed && <span className="rounded-full bg-tint-violet-soft px-2 py-0.5 text-tint-violet-ink">PII removed: {s.pii}</span>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ------------------------------------------------------------------ Step 4
export function StepExtract({ kb, book }: { kb: RevenueKB; book: Book }) {
  const all = useMemo(() => facts(kb, book), [kb, book]);
  const tags = useMemo(() => [...new Set(all.flatMap((f) => f.tags))].sort(), [all]);
  const [tag, setTag] = useState<string>("all");
  const [entity, setEntity] = useState<string | null>(null);
  const shown = all.filter((f) => (tag === "all" || f.tags.includes(tag)) && (!entity || f.entity === entity));
  const graph = useMemo(() => knowledgeGraph(kb, book, entity ? [entity] : book.deals.filter((d) => d.risks.length).map((d) => d.opp.id)), [kb, book, entity]);
  const trust = (g: string) => all.filter((f) => f.trust === g).length;
  const name = (id: string) => (id === "company" ? "Company" : kb.data.opportunities.find((o) => o.id === id)?.name ?? id);
  const groups = [...new Set(shown.map((f) => f.entity))];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[["Passages", kb.passages.length], ["Facts tied to passages", all.length], ["Trust A", trust("A")], ["Trust B / C", `${trust("B")} / ${trust("C")}`]].map(([l, v]) => (
          <div key={l as string} className="rounded-2xl border border-paper-line bg-white px-3 py-2 shadow-card"><div className="text-[11px] uppercase tracking-wide text-ink-faint">{l}</div><div className="font-serif text-2xl font-semibold text-ink">{v}</div></div>
        ))}
      </div>
      <Panel title="Revenue knowledge graph">
        <p className="mb-2 text-sm text-ink-soft">Reps own deals, deals sit on accounts, Halcyon Online rolls up to its group, and the dashed lines join duplicates. Highlighted: {entity ? name(entity) : "deals with a trap"}.</p>
        <div className="overflow-hidden rounded-xl border border-paper-line bg-paper"><GlowGraph nodes={graph.nodes} edges={graph.edges} height={420} labels="all" selected={entity} onSelect={(id) => setEntity((e) => (e === id ? null : kb.data.opportunities.some((o) => o.id === id) ? id : e))} /></div>
        <p className="mt-2 flex flex-wrap gap-3 text-xs text-ink-soft"><span>● deal, account or rep</span><span>Dashed line: a duplicate of</span><span>Click a deal to filter the facts below.</span></p>
      </Panel>
      <Panel title="Facts, each tied to its exact passage">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <label className="text-sm text-ink" htmlFor="fact-tag">Tag</label>
          <select id="fact-tag" value={tag} onChange={(e) => setTag(e.target.value)} className="min-h-[40px] rounded-lg border border-paper-line bg-white px-2 text-sm">
            <option value="all">All tags</option>
            {tags.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <label className="text-sm text-ink" htmlFor="fact-deal">Deal</label>
          <select id="fact-deal" value={entity ?? ""} onChange={(e) => setEntity(e.target.value || null)} className="min-h-[40px] max-w-full rounded-lg border border-paper-line bg-white px-2 text-sm">
            <option value="">All</option>
            {[...new Set(all.map((f) => f.entity))].map((id) => <option key={id} value={id}>{name(id)}</option>)}
          </select>
          <span className="text-xs text-ink-soft" aria-live="polite">{shown.length} facts</span>
        </div>
        <div className="space-y-3">
          {groups.map((g, k) => (
            <details key={`${g}-${entity ?? ""}`} open={k < 2 || !!entity} className="group rounded-xl border border-paper-line bg-paper px-3 py-2">
              <summary className="flex min-h-[36px] cursor-pointer list-none items-center gap-2 text-sm font-semibold text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
                <span aria-hidden className="transition-transform group-open:rotate-90">▸</span>{name(g)}<span className="font-normal text-ink-soft">({shown.filter((f) => f.entity === g).length} facts)</span>
              </summary>
              <ul className="mt-1.5 space-y-1.5">
                {shown.filter((f) => f.entity === g).map((f) => (
                  <li key={f.id} className="rounded-lg border border-paper-line bg-white px-3 py-2 text-sm">
                    <div className="flex flex-wrap items-center gap-1.5"><span className="font-semibold text-ink">{f.label}</span><Trust grade={f.trust} />{f.tags.map((t) => <Chip key={t} tone="cyan">{t}</Chip>)}</div>
                    <q className="mt-1 block break-words text-ink-soft">{f.cite.quote}</q>
                    <span className="text-xs text-ink-faint">{f.cite.source.replace(/_/g, " ")} · <code className="break-all">{f.cite.ref}</code> · {day(f.cite.date)}</span>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </Panel>
    </div>
  );
}
