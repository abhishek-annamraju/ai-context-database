"use client";
/**
 * Step 5: messiness and root causes. The mess in the data, clustered (with a table × cluster
 * map), the extracted tags it makes unreliable and why, and ranked ways to handle every data
 * gap, each one click from a rule in the context database.
 */
import Link from "next/link";
import { useMemo, useState } from "react";
import { ModelBanner } from "@/components/ModelBanner";
import { StepFooter } from "@/components/StepFooter";
import { Badge, Button, Code, ErrorNote, PageHeader, Spinner, Stat, cx } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useApi } from "@/lib/client/useApi";
import type { Issue } from "@/lib/engine/messiness";
import type { Cluster, ClusterId, GapPlan, GapStrategyId, RootCause } from "@/lib/engine/rca";
import { familyOf } from "@/lib/model/types";
import { tintAt } from "@/lib/tints";

interface View { issues: Issue[]; clusters: Cluster[]; rootCauses: RootCause[]; gaps: GapPlan[]; extracted: boolean }
const TONE = { high: "bad", medium: "warn", low: "neutral" } as const;
const CLUSTER_TINT: Record<ClusterId, number> = { identity: 0, units: 2, gaps: 4, drift: 1, meaning: 5, standards: 3 };
const SEV_DOT = { high: "bg-bad", medium: "bg-warn", low: "bg-ink-faint" } as const;
const fmt = (n: number) => n.toLocaleString("en-US");

export default function MessinessPage() {
  const { data, error, reload } = useApi<View>("/api/messiness");
  const [sel, setSel] = useState<ClusterId | null>(null);
  const [table, setTable] = useState<string | null>(null);
  const first = data?.clusters.find((c) => c.severity === "high") ?? data?.clusters.find((c) => c.issues.length);
  const active = sel ?? first?.id ?? null;
  return (
    <>
      <PageHeader step={5} title="Messiness & root causes" intro="What's wrong in the raw data, grouped into clusters; which extracted tags it makes unreliable, and why; and how to handle every gap. The checks are generic: they don't know where the problems were planted." todo="Pick the worst cluster, check the root causes, then choose how to handle each gap." />
      <ModelBanner />
      <ErrorNote error={error} />
      {!data ? <Spinner label="Scanning tables, documents and extracted tags" /> : (
        <div className="space-y-8">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Issues" value={data.issues.length} hint={`${data.issues.filter((i) => i.severity === "high").length} high severity`} />
            <Stat label="Clusters with issues" value={data.clusters.filter((c) => c.issues.length).length} hint={`of ${data.clusters.length}`} />
            <Stat label="Tags affected" value={data.extracted ? data.rootCauses.length : "–"} hint={data.extracted ? "extracted tags with a data root cause" : "extract in Step 4 first"} />
            <Stat label="Data gaps" value={data.gaps.length} hint="each with a recommended fix" />
          </div>
          <Clusters data={data} active={active} onSelect={(id, t) => { setSel(id); setTable(t); }} table={table} />
          <RootCauses data={data} />
          <Gaps gaps={data.gaps} onApplied={reload} />
        </div>
      )}
      <StepFooter slug="messiness" />
    </>
  );
}

function Clusters({ data, active, table, onSelect }: { data: View; active: ClusterId | null; table: string | null; onSelect: (id: ClusterId, table: string | null) => void }) {
  const tables = useMemo(() => [...new Set(data.issues.map((i) => i.source).filter((s) => !s.includes(" vs ")))].sort(), [data]);
  const cell = (c: Cluster, t: string) => c.issues.map((k) => data.issues[k]).filter((i) => i.source === t);
  const cur = data.clusters.find((c) => c.id === active);
  const rows = cur ? cur.issues.map((k) => data.issues[k]).filter((i) => !table || i.source === table) : [];
  return (
    <section aria-labelledby="clusters-h" className="space-y-4">
      <div>
        <h2 id="clusters-h" className="font-serif text-xl font-semibold text-ink">Where the mess is</h2>
        <p className="text-sm text-ink-soft">Six clusters of problems. Pick one, or a cell in the map, to see its issues.</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Clusters">
        {data.clusters.map((c) => {
          const t = tintAt(CLUSTER_TINT[c.id]);
          const on = c.id === active;
          return (
            <li key={c.id}>
              <button onClick={() => onSelect(c.id, null)} aria-pressed={on} disabled={!c.issues.length}
                className={cx("flex h-full w-full flex-col rounded-2xl border-2 p-4 text-left transition-colors motion-safe:duration-150 disabled:opacity-60", on ? t.selected : t.card, on && "shadow-lift")}>
                <span className="flex items-center gap-2">
                  {c.severity && <span aria-hidden className={cx("h-2.5 w-2.5 rounded-full", SEV_DOT[c.severity])} />}
                  <span className="font-semibold text-ink">{c.label}</span>
                  <span className={cx("ml-auto rounded-full px-2 py-0.5 text-xs font-bold", c.issues.length ? t.badge : "bg-paper-peri text-ink")}>{c.issues.length}</span>
                </span>
                <span className="mt-1 text-sm text-ink">{c.blurb}</span>
                <span className={cx("mt-2 text-xs font-medium", t.ink)}>{c.issues.length ? `${c.tables.length} ${c.tables.length === 1 ? "source" : "sources"}${c.severity ? ` · worst: ${c.severity}` : ""}` : "Nothing found"}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {/* On phones the tiles carry the clusters; the table × cluster map needs width. */}
      <div className="hidden overflow-x-auto rounded-2xl border border-paper-line bg-white p-3 shadow-card sm:block">
        <table className="w-full min-w-[640px] text-sm" aria-label="Issues by table and cluster">
          <thead>
            <tr>
              <th className="px-2 py-1.5 text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">Table</th>
              {data.clusters.map((c) => <th key={c.id} className="px-1 py-1.5 text-center text-xs font-semibold text-ink-soft">{c.label.split(" ")[0]}</th>)}
            </tr>
          </thead>
          <tbody>
            {tables.map((t) => (
              <tr key={t} className="border-t border-paper-line">
                <th scope="row" className="px-2 py-1 text-left font-mono text-xs font-medium text-ink">{t}</th>
                {data.clusters.map((c) => {
                  const xs = cell(c, t);
                  const worst = xs.find((i) => i.severity === "high") ?? xs.find((i) => i.severity === "medium") ?? xs[0];
                  const on = active === c.id && table === t;
                  return (
                    <td key={c.id} className="p-0.5 text-center">
                      {xs.length ? (
                        <button onClick={() => onSelect(c.id, t)} aria-label={`${xs.length} ${c.label} issues in ${t}`} aria-pressed={on}
                          className={cx("h-8 w-full min-w-[48px] rounded-md text-xs font-bold", worst.severity === "high" ? "bg-bad text-white" : worst.severity === "medium" ? "bg-warn-soft text-ink" : "bg-paper-peri text-ink", on && "ring-2 ring-ink ring-offset-1")}>
                          {xs.length}
                        </button>
                      ) : <span aria-hidden className="block h-8 rounded-md bg-paper" />}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 px-2 text-xs text-ink-soft">Red: a high-severity issue. Amber: medium. Grey: low. Documents that disagree appear under Conflicting meanings.</p>
      </div>

      {cur && (
        <div className="rounded-2xl border border-paper-line bg-white shadow-card animate-stage-in" aria-live="polite">
          <div className="flex flex-wrap items-center gap-2 border-b border-paper-line px-4 py-3">
            <h3 className="font-semibold text-ink">{cur.label}{table ? <span className="font-normal text-ink-soft"> · {table}</span> : null}</h3>
            <span className="text-sm text-ink-soft">{rows.length} {rows.length === 1 ? "issue" : "issues"}</span>
            {table && <button onClick={() => onSelect(cur.id, null)} className="ml-auto text-sm font-medium text-brand-deep hover:underline">Show all tables</button>}
          </div>
          <ul className="divide-y divide-paper-line">
            {rows.map((i, k) => (
              <li key={k} className="px-4 py-3">
                <div className="flex flex-wrap items-start gap-2">
                  <Badge tone={TONE[i.severity]}>{i.severity}</Badge>
                  <code className="rounded bg-paper px-1.5 py-0.5 text-xs text-ink">{i.check === "term_clash" ? i.source : `${i.source}${i.column ? `.${i.column}` : ""}`}</code>
                  <span className="w-full min-w-0 break-words text-sm text-ink sm:w-auto sm:flex-1">{i.message}</span>
                </div>
                {(i.evidence_sql || i.check === "term_clash") && <Evidence i={i} />}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** The SQL or the two clashing passages, rendered only once opened (long SQL stays out of the layout). */
function Evidence({ i }: { i: Issue }) {
  const [open, setOpen] = useState(false);
  return (
                  <details className="mt-2" onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
                    <summary className="cursor-pointer text-xs font-medium text-brand-deep">{i.check === "term_clash" ? "Show the two passages" : "Show the check"}</summary>
                    {!open ? null : i.check === "term_clash" && i.details ? (
                      <div className="mt-2 grid gap-3 md:grid-cols-2">
                        {(["excludes", "includes"] as const).map((k2) => {
                          const d = i.details![k2] as { doc: string; text: string };
                          return <blockquote key={k2} className="rounded-lg border-l-4 border-glow bg-paper p-3 text-sm"><div className="mb-1 text-xs font-semibold uppercase text-ink-soft">{d.doc} {k2}</div>{d.text}</blockquote>;
                        })}
                      </div>
                    ) : <div className="mt-2"><Code>{i.evidence_sql!}</Code></div>}
                  </details>
  );
}

function RootCauses({ data }: { data: View }) {
  const [all, setAll] = useState(false);
  const shown = all ? data.rootCauses : data.rootCauses.slice(0, 10);
  return (
    <section aria-labelledby="rca-h" className="space-y-3">
      <div>
        <h2 id="rca-h" className="font-serif text-xl font-semibold text-ink">Root causes: which tags are messy, and why</h2>
        <p className="text-sm text-ink-soft">A tag is what Step 4 filed a piece of extracted information under. When the data behind it is messy, answers that use the tag inherit the problem.</p>
      </div>
      {!data.extracted ? (
        <p className="rounded-2xl border border-dashed border-paper-edge bg-paper px-4 py-4 text-sm text-ink">No tags yet. <Link href="/steps/context" className="font-medium text-brand-deep underline">Tag & extract information in Step 4</Link>, then come back to see which tags the mess affects.</p>
      ) : !data.rootCauses.length ? (
        <p className="rounded-2xl border border-paper-line bg-ok-soft px-4 py-4 text-sm text-ink">None of the extracted tags depend on messy data.</p>
      ) : (
        <>
          <div className="hidden grid-cols-[1fr_1.6fr_1.2fr] gap-3 px-4 text-xs font-semibold uppercase tracking-wide text-ink-soft md:grid" aria-hidden><span>Messy tag</span><span>Root cause in the data</span><span>Fix</span></div>
          <ul className="space-y-2">
            {shown.map((rc) => {
              const t = tintAt(familyOf(rc.tag.family).tint);
              return (
                <li key={rc.tag.id} className="grid gap-3 rounded-2xl border border-paper-line bg-white p-4 shadow-card md:grid-cols-[1fr_1.6fr_1.2fr]">
                  <div className="min-w-0">
                    <Link href={`/steps/model?item=${encodeURIComponent(rc.tag.id)}`} className={cx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm font-semibold hover:shadow-sm", t.card, t.ink)}>
                      <span aria-hidden className={cx("h-2 w-2 rounded-full", SEV_DOT[rc.severity])} />{rc.tag.name}
                    </Link>
                    <p className="mt-1 text-xs text-ink-soft">{rc.fragments.length} extracted {rc.fragments.length === 1 ? "piece" : "pieces"}: {rc.fragments.slice(0, 2).map((f) => f.title).join("; ")}{rc.fragments.length > 2 ? "…" : ""}</p>
                  </div>
                  <ul className="space-y-1.5">
                    {rc.causes.slice(0, 3).map((c) => {
                      const ct = tintAt(CLUSTER_TINT[c.cluster]);
                      return (
                        <li key={c.issue} className="text-sm">
                          <span className={cx("mr-1.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold", ct.card, ct.ink)}>{data.clusters.find((x) => x.id === c.cluster)?.label}</span>
                          <code className="text-xs text-ink">{c.where}</code>
                          <span className="block break-words text-ink">{c.message}</span>
                        </li>
                      );
                    })}
                    {rc.causes.length > 3 && <li className="text-xs text-ink-soft">and {rc.causes.length - 3} more</li>}
                  </ul>
                  <ul className="space-y-1.5 text-sm text-ink">{[...new Set(rc.causes.map((c) => c.fix))].slice(0, 3).map((f) => <li key={f} className="flex gap-1.5"><span aria-hidden className="text-tint-teal-ink">→</span>{f}</li>)}</ul>
                </li>
              );
            })}
          </ul>
          {data.rootCauses.length > 10 && <Button variant="ghost" onClick={() => setAll((a) => !a)}>{all ? "Show fewer" : `Show all ${data.rootCauses.length} messy tags`}</Button>}
        </>
      )}
    </section>
  );
}

function Gaps({ gaps, onApplied }: { gaps: GapPlan[]; onApplied: () => Promise<void> | void }) {
  const [all, setAll] = useState(false);
  const shown = all ? gaps : gaps.slice(0, 6);
  return (
    <section aria-labelledby="gaps-h" className="space-y-3">
      <div>
        <h2 id="gaps-h" className="font-serif text-xl font-semibold text-ink">Data gaps: how Wis would handle them</h2>
        <p className="text-sm text-ink-soft">For each blank column Wis weighs the options using what the data and the context database say (another column with the same meaning, whether it&apos;s a category, an ID or a number, how much is missing) and recommends one. Choosing one adds a rule that answers follow.</p>
      </div>
      {!gaps.length ? <p className="rounded-2xl border border-paper-line bg-ok-soft px-4 py-4 text-sm text-ink">No blank values found.</p> : (
        <>
          <ul className="grid gap-3 lg:grid-cols-2">{shown.map((g) => <GapCard key={`${g.table}.${g.column}`} g={g} onApplied={onApplied} />)}</ul>
          {gaps.length > 6 && <Button variant="ghost" onClick={() => setAll((a) => !a)}>{all ? "Show fewer" : `Show all ${gaps.length} gaps`}</Button>}
        </>
      )}
    </section>
  );
}

function GapCard({ g, onApplied }: { g: GapPlan; onApplied: () => Promise<void> | void }) {
  const [choice, setChoice] = useState<GapStrategyId>(g.recommended);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const apply = async () => {
    setBusy(true), setError(null);
    try {
      const r = await api<{ done: string[] }>("/api/messiness", { method: "POST", json: { op: "gap", table: g.table, column: g.column, strategy: choice } });
      setDone(r.done.join(". "));
      await onApplied();
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const pct = Math.round(g.rate * 100);
  return (
    <li className="flex flex-col rounded-2xl border border-paper-line bg-white p-4 shadow-card">
      <div className="flex flex-wrap items-baseline gap-2">
        <code className="break-all font-semibold text-ink">{g.table}.{g.column}</code>
        <span className="text-xs text-ink-soft">{g.type}</span>
        {g.field && <Link href={`/steps/model?item=${encodeURIComponent(g.field.id)}`} className="ml-auto text-xs font-medium text-brand-deep hover:underline">{g.field.name} →</Link>}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-paper-peri" aria-hidden><div className={cx("h-full rounded-full", pct >= 30 ? "bg-bad" : pct >= 10 ? "bg-warn" : "bg-tint-teal-solid")} style={{ width: `${Math.max(2, pct)}%` }} /></div>
        <span className="text-sm font-semibold text-ink">{pct}% blank</span>
        <span className="text-xs text-ink-soft">({fmt(g.rows)} rows)</span>
      </div>
      <fieldset className="mt-3 space-y-1.5">
        <legend className="sr-only">How to handle blank {g.column}</legend>
        {g.strategies.map((s) => (
          <label key={s.id} className={cx("flex cursor-pointer gap-2 rounded-xl border px-3 py-2 text-sm", choice === s.id ? "border-brand bg-brand-soft" : "border-paper-line hover:bg-paper")}>
            <input type="radio" name={`${g.table}.${g.column}`} checked={choice === s.id} onChange={() => setChoice(s.id)} className="mt-1 accent-brand" />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-1.5 font-medium text-ink">{s.label}{s.id === g.recommended && <span className="rounded-md bg-tint-violet-ink px-1.5 py-0.5 text-[11px] font-semibold text-white">Wis recommends</span>}</span>
              <span className="block text-ink">{s.how}</span>
              <span className="block text-xs text-ink-soft">{s.why}</span>
            </span>
            <span className="w-10 shrink-0 text-right text-xs font-semibold text-ink-soft" title="How well it fits">{Math.round(s.score * 100)}</span>
          </label>
        ))}
      </fieldset>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button variant="primary" disabled={busy} onClick={apply}>{busy ? "Adding…" : "Add as a rule"}</Button>
        <span className="text-sm" aria-live="polite">{done ? <span className="text-tint-teal-ink">✓ {done}. <Link href={`/steps/model?item=${encodeURIComponent(`rule.gap_${g.table}_${g.column}`.toLowerCase().replace(/[^a-z0-9_.]+/g, "_"))}`} className="underline">Open the rule</Link></span> : null}</span>
      </div>
      <ErrorNote error={error} />
    </li>
  );
}
