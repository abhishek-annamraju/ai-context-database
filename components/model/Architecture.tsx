"use client";
/**
 * How the context database is built, at a glance: three stores (vector, structured, text
 * vault), each holding the kinds of context it is best at, and a memory that works like a
 * person's: new things are held briefly and fade unless they prove themselves; proven
 * things are consolidated into long-term memory. Every number is a live count.
 */
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { cx } from "@/components/ui";
import { familyOf } from "@/lib/model/types";
import { tintAt } from "@/lib/tints";
import { useModel } from "./shared";

const fmt = (n: number) => n.toLocaleString("en-US");

function Cylinder({ tint }: { tint: number }) {
  const t = tintAt(tint);
  return (
    <span aria-hidden className={cx("relative grid h-14 w-12 shrink-0 place-items-center", t.ink)}>
      <svg viewBox="0 0 48 56" className="h-14 w-12">
        <path d="M4 10v36c0 4.4 9 8 20 8s20-3.6 20-8V10" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="2.5" />
        <ellipse cx="24" cy="10" rx="20" ry="8" fill="white" stroke="currentColor" strokeWidth="2.5" />
        <path d="M4 22c0 4.4 9 8 20 8s20-3.6 20-8M4 34c0 4.4 9 8 20 8s20-3.6 20-8" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.6" />
      </svg>
    </span>
  );
}

function Store({ tint, title, line, big, bigLabel, holds, here, prod }: { tint: number; title: string; line: string; big: string; bigLabel: string; holds: ReactNode; here: string; prod: string }) {
  const t = tintAt(tint);
  return (
    <li className={cx("flex flex-col rounded-2xl border-2 bg-white p-4", t.card.split(" ").find((c) => c.startsWith("border-")))}>
      <div className="flex items-start gap-3">
        <Cylinder tint={tint} />
        <div className="min-w-0">
          <h3 className="font-serif text-lg font-semibold leading-tight text-ink">{title}</h3>
          <p className="text-sm text-ink">{line}</p>
        </div>
      </div>
      <div className="mt-3 flex items-baseline gap-2"><span className={cx("text-2xl font-bold", t.ink)}>{big}</span><span className="text-sm text-ink-soft">{bigLabel}</span></div>
      <div className="mt-2 flex flex-wrap gap-1.5">{holds}</div>
      <dl className="mt-auto space-y-1 pt-3 text-xs">
        <div className="flex gap-1.5"><dt className="shrink-0 font-semibold text-ink">Runs here:</dt><dd className="text-ink">{here}</dd></div>
        <div className="flex gap-1.5"><dt className="shrink-0 font-semibold text-ink">In production:</dt><dd className="text-ink">{prod}</dd></div>
      </dl>
    </li>
  );
}

export function Architecture() {
  const { view, go } = useModel();
  // Collapsed by default; remembers if someone opens it.
  const [open, setOpen] = useState(false);
  useEffect(() => { try { if (localStorage.getItem("ctxdb.arch") === "open") setOpen(true); } catch { /* storage unavailable */ } }, []);
  const toggle = () => { setOpen((o) => { try { localStorage.setItem("ctxdb.arch", o ? "closed" : "open"); } catch { /* ignore */ } return !o; }); };

  const s = view.storage;
  const live = view.model.items.filter((i) => i.status !== "superseded");
  const count = (f: string) => live.filter((i) => i.family === f).length;
  const sections = live.filter((i) => i.family === "document_class").reduce((a, i) => a + ((i.spec?.sections as unknown[] | undefined)?.length ?? 0), 0);
  const chip = (f: string, label?: string) => {
    const t = tintAt(familyOf(f).tint);
    return <button key={f} onClick={() => go({ view: "collection", family: f })} className={cx("rounded-full border px-2.5 py-1 text-xs font-medium hover:shadow-sm", t.card, t.ink)}>{label ?? familyOf(f).label} · {fmt(count(f))}</button>;
  };
  const tag = (text: string) => <span className="rounded-full bg-paper px-2.5 py-1 text-xs font-medium text-ink">{text}</span>;
  const short = s.tiers.on_probation, long = s.tiers.dormant + s.tiers.front_of_mind, focus = s.tiers.front_of_mind, faded = s.tiers.archived;
  const extracted = view.extracted && s.vectors > 0;
  const n = (k: number, one: string, many: string) => `${fmt(k)} ${k === 1 ? one : many}`;

  return (
    <section aria-labelledby="arch-h" className="overflow-hidden rounded-3xl border border-paper-line bg-gradient-to-br from-white via-white to-brand-soft/60 shadow-card">
      <div className="flex flex-wrap items-center gap-3 px-5 pt-5">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold uppercase tracking-widest text-glow">How your context database works</div>
          <h2 id="arch-h" className="font-serif text-xl font-semibold text-ink">Three stores, and a memory that works like yours</h2>
        </div>
        <button onClick={toggle} aria-expanded={open} aria-controls="arch-body" className="min-h-[40px] rounded-lg px-3 text-sm font-medium text-brand-deep hover:bg-brand-soft">{open ? "Hide" : "Show"}</button>
      </div>
      {!open ? (
        <p className="px-5 pb-5 pt-1 text-sm text-ink">Vector database · structured database · text vault — with short-term and long-term memory.</p>
      ) : (
        <div id="arch-body" className="space-y-5 p-5 pt-3">
          <p className="max-w-3xl text-sm text-ink">Each kind of context goes where it is easiest to find again. A question is routed to the store, or stores, that can answer it, and the answer cites where it came from.</p>
          <ul className="grid gap-3 lg:grid-cols-3" aria-label="The three stores">
            <Store tint={2} title="Vector database" line="Finds context by meaning, even when the words differ."
              big={extracted ? fmt(s.vectors) : fmt(count("concept") + sections)} bigLabel={extracted ? `${s.vectors === 1 ? "passage" : "passages"} embedded (${s.dims} dimensions)` : "meanings and sections ready to embed"}
              holds={<>{chip("concept", "Concepts & meanings")}{tag(`${fmt(sections)} document sections`)}{extracted ? tag(n(s.vectors, "passage", "passages")) : tag("passages after extraction")}</>}
              here={`Postgres, ${s.dims}-dimension embeddings with cosine similarity (ctx.fragment_vectors)`} prod="pgvector with an HNSW index, or a managed vector database" />
            <Store tint={3} title="Structured database" line="Exact facts: IDs, fields, units, formulas and numbers."
              big={fmt(s.rows)} bigLabel={`rows in ${n(s.tables, "connected table", "connected tables")}`}
              holds={<>{chip("entity")}{chip("field")}{chip("metric")}{chip("rule")}</>}
              here="Postgres: the model (ctx.model_items) and your connected tables, queried with SQL built from the question" prod="Your warehouse (Postgres, Snowflake, BigQuery) through a read-only connector" />
            <Store tint={4} title="Text & information vault" line="The original words, and exactly where they came from."
              big={extracted ? fmt(s.passages) : fmt(count("document_class"))} bigLabel={extracted ? `${s.passages === 1 ? "passage" : "passages"}, each pointing to its source` : "document classes it will hold"}
              holds={<>{chip("document_class")}{extracted ? tag(n(s.passages, "passage", "passages")) : tag("passages after extraction")}</>}
              here="Postgres full-text search (tsvector + GIN), each passage with a pointer back to its page and line" prod="Object storage (S3) for originals, plus a search index such as OpenSearch" />
          </ul>

          <div className="rounded-2xl border border-paper-line bg-white p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-serif text-lg font-semibold text-ink">Memory, like a brain</h3>
              <Link href="/steps/learn?tab=memory" className="text-sm font-medium text-brand-deep hover:underline">See it in Step 8 →</Link>
            </div>
            <p className="text-sm text-ink">New context is held in short-term memory and fades unless it proves itself. Context that is used correctly and approved is consolidated into long-term memory, the way the hippocampus hands lasting memories to the neocortex.{!extracted && " The counts fill in once Step 5 extracts context."}</p>
            <MemoryDiagram short={short} long={long} focus={focus} faded={faded} budget={s.frontBudget} halfLife={s.halfLifeDays} />
            <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
              <div className="rounded-lg bg-tint-amber-soft px-3 py-2"><dt className="font-semibold text-tint-amber-ink">Short-term · runs here</dt><dd className="text-ink">A &quot;fresh&quot; score that jumps on use and halves every {s.halfLifeDays} days. In production: Redis with time-to-live keys.</dd></div>
              <div className="rounded-lg bg-tint-indigo-soft px-3 py-2"><dt className="font-semibold text-tint-indigo-ink">Long-term · runs here</dt><dd className="text-ink">An &quot;established&quot; score that grows with correct use and approval, with separate up/down thresholds so items don&apos;t flicker. In production: Postgres plus the vector index.</dd></div>
            </dl>
          </div>
        </div>
      )}
    </section>
  );
}

/** Short-term → (consolidation) → long-term, with the "in focus" working set and what fades away. */
function MemoryDiagram({ short, long, focus, faded, budget, halfLife }: { short: number; long: number; focus: number; faded: number; budget: number; halfLife: number }) {
  return (
    <figure className="mt-3">
      {/* On a phone the diagram becomes a stacked list, rather than a shrunken picture. */}
      <ol className="space-y-2 sm:hidden" aria-label="Memory">
        <li className="rounded-xl bg-tint-teal-soft px-3 py-2 text-sm text-ink"><strong className="text-tint-teal-ink">In focus now:</strong> {focus} of {budget}</li>
        <li className="rounded-xl bg-tint-amber-soft px-3 py-2 text-sm text-ink"><strong className="text-tint-amber-ink">Short-term:</strong> {short} new, on probation</li>
        <li aria-hidden className="text-center text-sm font-semibold text-tint-indigo-ink">↓ consolidation: correct use + your approval</li>
        <li className="rounded-xl bg-tint-indigo-soft px-3 py-2 text-sm text-ink"><strong className="text-tint-indigo-ink">Long-term:</strong> {long} proven</li>
        <li className="px-3 text-sm text-ink-soft">Fades with a {halfLife}-day half-life → archived: {faded}</li>
      </ol>
      <svg viewBox="0 0 720 240" role="img" aria-label={`Short-term memory holds ${short} items, long-term memory ${long}, ${focus} of ${budget} are in focus now, ${faded} have faded.`} className="hidden h-auto w-full sm:block" fontFamily="inherit">
        <defs>
          <marker id="mem-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="11" markerHeight="11" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="#4F46E5" /></marker>
          <marker id="mem-fade" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="#9AA3BC" /></marker>
        </defs>
        <rect x="270" y="8" width="180" height="32" rx="16" fill="#DAF5EC" stroke="#A6E5D2" strokeWidth="1.5" />
        <text x="360" y="29" textAnchor="middle" fontSize="13" fontWeight="600" fill="#0B6450">In focus now: {focus} of {budget}</text>
        <path d="M190 72 C225 52 252 44 270 30" fill="none" stroke="#A6E5D2" strokeWidth="1.5" strokeDasharray="4 4" />
        <path d="M530 72 C495 52 468 44 450 30" fill="none" stroke="#A6E5D2" strokeWidth="1.5" strokeDasharray="4 4" />
        <ellipse cx="160" cy="132" rx="130" ry="64" fill="#FFEFD3" stroke="#F8CF8A" strokeWidth="2" />
        <text x="160" y="104" textAnchor="middle" fontSize="13" fontWeight="600" fill="#7A4300">Short-term memory</text>
        <text x="160" y="138" textAnchor="middle" fontSize="26" fontWeight="700" fill="#171A35">{short}</text>
        <text x="160" y="160" textAnchor="middle" fontSize="11" fill="#7A4300">new, on probation</text>
        <text x="160" y="175" textAnchor="middle" fontSize="11" fill="#7A4300">like the hippocampus</text>
        <ellipse cx="560" cy="132" rx="130" ry="64" fill="#E4E6FF" stroke="#C3C8FF" strokeWidth="2" />
        <text x="560" y="104" textAnchor="middle" fontSize="13" fontWeight="600" fill="#3730A3">Long-term memory</text>
        <text x="560" y="138" textAnchor="middle" fontSize="26" fontWeight="700" fill="#171A35">{long}</text>
        <text x="560" y="160" textAnchor="middle" fontSize="11" fill="#3730A3">proven, established</text>
        <text x="560" y="175" textAnchor="middle" fontSize="11" fill="#3730A3">like the neocortex</text>
        <text x="360" y="118" textAnchor="middle" fontSize="12" fontWeight="600" fill="#3730A3">Consolidation</text>
        <path d="M300 132 L418 132" fill="none" stroke="#4F46E5" strokeWidth="3" strokeDasharray="9 7" markerEnd="url(#mem-arrow)" className="motion-safe:animate-[memflow_1.6s_linear_infinite]" />
        <text x="360" y="152" textAnchor="middle" fontSize="11" fill="#171A35">correct use</text>
        <text x="360" y="166" textAnchor="middle" fontSize="11" fill="#171A35">+ your approval</text>
        <path d="M160 198 L160 222 L290 222" fill="none" stroke="#9AA3BC" strokeWidth="2" strokeDasharray="5 5" markerEnd="url(#mem-fade)" />
        <text x="298" y="226" fontSize="11" fill="#64708B">fades (half-life {halfLife} days) → archived: {faded}</text>
      </svg>
    </figure>
  );
}
