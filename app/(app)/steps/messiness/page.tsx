"use client";
/**
 * Step 5: messiness, health and readiness, one screen at a time. First how ready the context
 * database is, as one score made of parts you can act on; then a short summary and tabs: the
 * clusters (pick one to see its issues right below), root causes grouped by the data problem
 * they share, every issue resolved one at a time (by a person or by Wis, each recorded), the
 * full issue list with filters, and the health of the extracted knowledge (tested conflicts,
 * tables with no context, knowledge to review). Details are plain English; the technical
 * check is one level deeper.
 */
import Link from "next/link";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ModelGaps } from "@/components/model/StepPanels";
import { Ring } from "@/components/model/ReviewDeck";
import { ModelBanner } from "@/components/ModelBanner";
import { StepFooter } from "@/components/StepFooter";
import { Badge, Button, Code, ErrorNote, PageHeader, Spinner, Tabs, cx } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useApi } from "@/lib/client/useApi";
import type { HealthIssue } from "@/lib/engine/health";
import type { Issue } from "@/lib/engine/messiness";
import type { ContextReadiness, ReadyPart } from "@/lib/engine/ready";
import type { Cluster, ClusterId, GapPlan, RootCause } from "@/lib/engine/rca";
import type { Explanation, Plan } from "@/lib/engine/resolve";
import { familyOf } from "@/lib/model/types";
import { tintAt } from "@/lib/tints";

interface View {
  issues: Issue[]; clusters: Cluster[]; rootCauses: RootCause[]; gaps: GapPlan[]; extracted: boolean;
  decisions: Record<string, { strategy: string | null; status: string; ruleId: string }>;
  plans: Plan[]; explanations: Explanation[];
  resolutions: Record<string, Resolution>;
  readiness: ContextReadiness; health: HealthIssue[]; modelGaps: Parameters<typeof ModelGaps>[0]["gaps"];
  kpis: { high: number; rowsAffected: number; tables: number; columns: number; tagsAffected: number; questionsAffected: string[]; decided: number; resolved: number; gaps: number; issuesResolved: number; approved: number };
}
interface Resolution { strategy: string; label: string; effect: string; chosenBy: string; by: string | null; at: string | null; status: string; ruleId: string }
const TONE = { high: "bad", medium: "warn", low: "neutral" } as const;
const CLUSTER_TINT: Record<ClusterId, number> = { identity: 0, units: 2, gaps: 4, drift: 1, meaning: 5, standards: 3, extraction: 0 };
const SEV_DOT = { high: "bg-bad", medium: "bg-warn", low: "bg-ink-faint" } as const;
const fmt = (n: number) => n.toLocaleString("en-US");
const where = (i: Issue) => (i.check === "term_clash" ? i.source : `${i.source}${i.column ? `.${i.column}` : ""}`);
const itemHref = (id: string) => `/steps/model?item=${encodeURIComponent(id)}`;

const TABS = ["overview", "causes", "resolve", "all", "health"];

export default function MessinessPage() {
  return <Suspense fallback={<Spinner />}><MessinessStep /></Suspense>;
}

function MessinessStep() {
  const { data, error, reload } = useApi<View>("/api/messiness");
  const params = useSearchParams();
  const router = useRouter();
  const [tab, setTabState] = useState(() => (TABS.includes(params.get("tab") ?? "") ? params.get("tab")! : "overview"));
  // The tab is in the address so links (and the old Health check address) land on it.
  const setTab = (t: string) => { setTabState(t); router.replace(t === "overview" ? "/steps/messiness" : `/steps/messiness?tab=${t}`, { scroll: false }); };
  const [focus, setFocus] = useState<number | null>(null);
  const resolve = (k: number) => { setFocus(k); setTab("resolve"); };
  const tabsRef = useRef<HTMLDivElement>(null);
  const go = (t: string) => { setTab(t); requestAnimationFrame(() => tabsRef.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })); };
  const healthCount = data ? data.health.filter((h) => h.severity !== "low" && !h.title.startsWith("Resolved")).length : 0;
  return (
    <>
      <PageHeader step={5} title="Messiness, health & readiness" intro="How ready your context database is to answer, and what holds it back: what's wrong in the raw data and in how it was extracted, which tags it makes unreliable, whether definitions conflict, and how each issue was resolved. The checks are generic: they don't know where the problems were planted." todo="Check the readiness score, then resolve the issues and conflicts that hold it back (or let Wis resolve them)." />
      <ModelBanner />
      <ErrorNote error={error} />
      {!data ? <Spinner label="Scanning tables, documents, extracted tags and their health" /> : (
        <div className="space-y-5">
          <ReadinessPanel r={data.readiness} onTab={go} />
          <Summary k={data.kpis} total={data.issues.length} />
          <div ref={tabsRef} className="scroll-mt-24" />
          <Tabs label="Messiness views" active={tab} onChange={setTab} tabs={[
            { id: "overview", label: "Clusters" },
            { id: "causes", label: `Root causes (${groupCauses(data).length})` },
            { id: "resolve", label: `Resolve (${data.kpis.issuesResolved}/${data.issues.length})`, done: data.kpis.issuesResolved === data.issues.length },
            { id: "all", label: `All issues (${data.issues.length})` },
            { id: "health", label: `Knowledge health (${healthCount})`, done: !healthCount },
          ]} />
          <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
            {tab === "overview" && <Overview data={data} onResolve={resolve} />}
            {tab === "causes" && <Causes data={data} />}
            {tab === "resolve" && <Resolve data={data} start={focus} onSaved={reload} />}
            {tab === "all" && <AllIssues data={data} onResolve={resolve} />}
            {tab === "health" && <Health data={data} onSaved={reload} onExtraction={() => setTab("resolve")} />}
          </div>
        </div>
      )}
      <StepFooter slug="messiness" hint="Raise the readiness score: resolve issues and settle conflicts." />
    </>
  );
}

// ------------------------------------------------------------------ how ready the context database is
const LEVEL = { ready: "text-tint-teal-ink", almost: "text-brand-deep", not_ready: "text-bad" } as const;
const BAR = (x: number) => (x >= 0.85 ? "bg-tint-teal-ink" : x >= 0.5 ? "bg-brand" : "bg-bad");

function ReadinessPanel({ r, onTab }: { r: ContextReadiness; onTab: (t: string) => void }) {
  const top = r.next[0];
  const Act = ({ p, className }: { p: ReadyPart; className?: string }) => p.action.href
    ? <Link href={p.action.href} className={className}>{p.action.label} →</Link>
    : <button onClick={() => onTab(p.action.tab!)} className={className}>{p.action.label} →</button>;
  return (
    <section aria-labelledby="ready-h" className="rounded-2xl border border-paper-line bg-white p-4 shadow-card sm:p-5">
      <div className="flex flex-col gap-4 md:flex-row md:items-start">
        <div className="flex items-center gap-3 md:w-64 md:shrink-0">
          <span className={cx("relative grid place-items-center", LEVEL[r.level])}>
            <Ring value={r.score} total={100} size={84} label={`Readiness ${r.score} out of 100`} />
            <span className="absolute font-serif text-2xl font-semibold">{r.score}</span>
          </span>
          <div className="min-w-0">
            <h2 id="ready-h" className="text-sm font-medium text-ink-soft">How ready is the context database?</h2>
            <p className={cx("font-serif text-xl font-semibold", LEVEL[r.level])}>{r.label}</p>
            {r.blockers.length > 0 && <p className="text-xs text-ink-soft">Not ready while {r.blockers.join(", ")}.</p>}
          </div>
        </div>
        <ul className="grid min-w-0 flex-1 gap-x-5 gap-y-2 sm:grid-cols-2" aria-label="What the readiness score is made of">
          {r.parts.map((p) => (
            <li key={p.id} className="min-w-0">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="truncate font-medium text-ink" title={p.detail}>{p.label}</span>
                <span className="shrink-0 tabular-nums text-ink-soft"><span className="font-semibold text-ink">{Math.round(p.score * 100)}%</span> · weight {p.weight}</span>
              </div>
              <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-paper-peri"><span className={cx("block h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500", BAR(p.score))} style={{ width: `${Math.max(2, p.score * 100)}%` }} /></span>
              <details className="group mt-0.5 text-xs">
                <summary className="cursor-pointer text-ink-soft hover:text-ink">Why {Math.round(p.score * 100)}%</summary>
                <p className="mt-0.5 text-ink">{p.detail} {p.score < 1 && <Act p={p} className="font-medium text-brand-deep hover:underline" />}</p>
              </details>
            </li>
          ))}
        </ul>
      </div>
      {top && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-paper-line pt-3 text-sm">
          <span className="font-semibold text-ink">Biggest gain next:</span>
          <span className="text-ink">{top.label} ({Math.round(top.score * 100)}%)</span>
          <Act p={top} className="ml-auto inline-flex min-h-[36px] items-center rounded-lg bg-brand px-3 font-medium text-white hover:bg-brand-deep" />
        </div>
      )}
    </section>
  );
}

function Summary({ k, total }: { k: View["kpis"]; total: number }) {
  const items: [string, string, string, string?][] = [
    ["High-severity issues", fmt(k.high), "most likely to give wrong answers", k.high ? "text-bad" : undefined],
    ["Rows affected", fmt(k.rowsAffected), "duplicated, re-issued, blank or stale"],
    ["Tables · columns affected", `${k.tables} · ${k.columns}`, "need attention"],
    ["Context tags affected", fmt(k.tagsAffected), k.questionsAffected.length ? `touch ${k.questionsAffected.length} of your questions` : "extracted knowledge at risk"],
    ["Issues resolved", `${k.issuesResolved} of ${total}`, k.approved ? `${k.approved} approved in Step 2` : "by you or by Wis, each recorded"],
  ];
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" aria-label="Summary">
      {items.map(([label, value, hint, tone]) => (
        <li key={label} className="rounded-xl border border-paper-line bg-white px-3 py-2.5 shadow-card">
          <div className="text-xs font-medium text-ink-soft">{label}</div>
          <div className={cx("font-serif text-xl font-semibold text-ink", tone)}>{value}</div>
          <div className="truncate text-xs text-ink-soft" title={hint}>{hint}</div>
        </li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------------ clusters
function Overview({ data, onResolve }: { data: View; onResolve: (k: number) => void }) {
  const first = data.clusters.find((c) => c.severity === "high") ?? data.clusters.find((c) => c.issues.length);
  const [sel, setSel] = useState<ClusterId | null>(first?.id ?? null);
  const [table, setTable] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const pick = (id: ClusterId, t: string | null = null) => {
    setSel(id); setTable(t);
    requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
  };
  const cur = data.clusters.find((c) => c.id === sel);
  const rows = cur ? cur.issues.map((k) => [k, data.issues[k]] as const).filter(([, i]) => !table || i.source === table) : [];
  return (
    <div className="space-y-4">
      <ul className="grid grid-cols-2 gap-2 md:grid-cols-3" aria-label="Clusters">
        {data.clusters.map((c) => {
          const t = tintAt(CLUSTER_TINT[c.id]);
          const on = c.id === sel;
          return (
            <li key={c.id}>
              <button onClick={() => pick(c.id)} aria-pressed={on} disabled={!c.issues.length} title={c.blurb}
                className={cx("flex h-full w-full items-center gap-2 rounded-xl border-2 px-3 py-2.5 text-left transition-colors motion-safe:duration-150 disabled:opacity-50", on ? cx(t.selected, "shadow-lift") : cx(t.card, "hover:border-ink/20"))}>
                {c.severity && <span aria-hidden className={cx("h-2.5 w-2.5 shrink-0 rounded-full", SEV_DOT[c.severity])} />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{c.label}</span>
                  <span className={cx("block text-xs", t.ink)}>{c.issues.length ? `worst: ${c.severity}` : "nothing found"}</span>
                </span>
                <span className={cx("shrink-0 rounded-full px-2 py-0.5 text-xs font-bold", c.issues.length ? t.badge : "bg-paper-peri text-ink")}>{c.issues.length}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {cur && (
        <div ref={panel} className="scroll-mt-24 rounded-2xl border border-paper-line bg-white shadow-card animate-stage-in" aria-live="polite" aria-label={`${cur.label} issues`}>
          <div className="flex flex-wrap items-center gap-2 border-b border-paper-line px-4 py-3">
            <h2 className="font-semibold text-ink">{cur.label}{table ? <span className="font-normal text-ink-soft"> · {table}</span> : null}</h2>
            <span className="text-sm text-ink-soft">{rows.length} {rows.length === 1 ? "issue" : "issues"} · {cur.blurb}</span>
            {table && <button onClick={() => setTable(null)} className="ml-auto text-sm font-medium text-brand-deep hover:underline">All tables</button>}
            {rows.length > 0 && <button onClick={() => onResolve(rows[0][0])} className="ml-auto text-sm font-medium text-brand-deep hover:underline">Resolve these →</button>}
          </div>
          <ul className="divide-y divide-paper-line">{rows.map(([k, i]) => <IssueRow key={k} k={k} i={i} data={data} onResolve={onResolve} />)}</ul>
        </div>
      )}

      <details className="rounded-2xl border border-paper-line bg-white shadow-card">
        <summary className="cursor-pointer px-4 py-3 font-semibold text-ink">Affected tables <span className="font-normal text-ink-soft">· which tables have which kinds of problems</span></summary>
        <Matrix data={data} active={sel} table={table} onPick={pick} />
      </details>
    </div>
  );
}

function Matrix({ data, active, table, onPick }: { data: View; active: ClusterId | null; table: string | null; onPick: (id: ClusterId, t: string) => void }) {
  const tables = useMemo(() => [...new Set(data.issues.map((i) => i.source).filter((s) => !s.includes(" vs ")))].sort(), [data]);
  return (
    <div className="overflow-x-auto border-t border-paper-line p-3">
      <table className="w-full min-w-[560px] text-sm" aria-label="Issues by table and cluster">
        <thead><tr><th className="px-2 py-1.5 text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">Table</th>{data.clusters.map((c) => <th key={c.id} className="px-1 py-1.5 text-center text-xs font-semibold text-ink-soft">{c.label.split(" ")[0]}</th>)}</tr></thead>
        <tbody>
          {tables.map((t) => (
            <tr key={t} className="border-t border-paper-line">
              <th scope="row" className="px-2 py-1 text-left font-mono text-xs font-medium text-ink">{t}</th>
              {data.clusters.map((c) => {
                const xs = c.issues.map((k) => data.issues[k]).filter((i) => i.source === t);
                const worst = xs.find((i) => i.severity === "high") ?? xs.find((i) => i.severity === "medium") ?? xs[0];
                return (
                  <td key={c.id} className="p-0.5 text-center">
                    {xs.length ? <button onClick={() => onPick(c.id, t)} aria-label={`${xs.length} ${c.label} issues in ${t}`} aria-pressed={active === c.id && table === t}
                      className={cx("h-7 w-full min-w-[44px] rounded-md text-xs font-bold", worst.severity === "high" ? "bg-bad text-white" : worst.severity === "medium" ? "bg-warn-soft text-ink" : "bg-paper-peri text-ink", active === c.id && table === t && "ring-2 ring-ink ring-offset-1")}>{xs.length}</button>
                      : <span aria-hidden className="block h-7 rounded-md bg-paper" />}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 px-2 text-xs text-ink-soft">Red: high severity. Amber: medium. Grey: low. Documents that disagree are under Conflicting meanings.</p>
    </div>
  );
}

/** One issue: the message first; a plain-English explanation, how it was resolved, affected tags, and (one level deeper) the technical check. */
function IssueRow({ k, i, data, onResolve }: { k: number; i: Issue; data: View; onResolve: (k: number) => void }) {
  const [open, setOpen] = useState(false);
  const tags = data.rootCauses.filter((rc) => rc.causes.some((c) => c.issue === k));
  const plan = data.plans[k], ex = data.explanations[k], res = data.resolutions[plan.key];
  return (
    <li className="px-4 py-2.5">
      <div className="flex flex-wrap items-start gap-2">
        <Badge tone={TONE[i.severity]}>{i.severity}</Badge>
        <code className="break-all rounded bg-paper px-1.5 py-0.5 text-xs text-ink">{where(i)}</code>
        <span className="w-full min-w-0 break-words text-sm text-ink sm:w-auto sm:flex-1">{i.message}</span>
        {res && <Badge tone="ok">resolved</Badge>}
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="shrink-0 text-xs font-medium text-brand-deep hover:underline">{open ? "Hide details" : "Details"}</button>
      </div>
      {open && (
        <div className="mt-2 space-y-2 rounded-xl bg-paper p-3 text-sm animate-stage-in">
          <p><span className="font-semibold text-ink">How we found it. </span><span className="text-ink">{ex.how}</span></p>
          <p><span className="font-semibold text-ink">What it means for answers. </span><span className="text-ink">{ex.means}</span></p>
          {res ? <ResolutionRecord r={res} /> : <p><span className="font-semibold text-ink">Wis recommends. </span><span className="text-ink">{plan.strategies[0].label}: {plan.strategies[0].how}</span> <button onClick={() => onResolve(k)} className="font-medium text-brand-deep underline">Resolve →</button></p>}
          {tags.length > 0 && <p className="flex flex-wrap items-center gap-1.5 text-xs"><span className="text-ink-soft">Makes these tags unreliable:</span>{tags.map((rc) => <TagChip key={rc.tag.id} rc={rc} />)}</p>}
          {(i.evidence_sql || i.check === "term_clash") && (
            <details className="text-xs">
              <summary className="cursor-pointer text-ink-soft hover:text-ink">Technical check (for data engineers)</summary>
              <div className="mt-2">
                {i.check === "term_clash" && i.details ? (
                  <div className="grid gap-2 md:grid-cols-2">
                    {(["excludes", "includes"] as const).map((k2) => { const d = i.details![k2] as { doc: string; text: string }; return <blockquote key={k2} className="rounded-lg border-l-4 border-glow bg-white p-2.5 text-sm"><div className="mb-1 text-xs font-semibold uppercase text-ink-soft">{d.doc} {k2}</div>{d.text}</blockquote>; })}
                  </div>
                ) : <Code>{i.evidence_sql!}</Code>}
              </div>
            </details>
          )}
        </div>
      )}
    </li>
  );
}

/** How an issue was resolved: what was done, who chose it (a person or Wis), when, and what changes for answers. */
function ResolutionRecord({ r }: { r: Resolution }) {
  return (
    <div className="rounded-lg border border-tint-teal-line bg-ok-soft p-2.5 text-sm" role="status">
      <div className="font-semibold text-tint-teal-ink">✓ Resolved: {r.label}</div>
      <div className="text-ink">{r.effect}</div>
      <div className="mt-1 text-xs text-ink-soft">
        {r.chosenBy === "wis" ? `Chosen by Wis (its recommendation)${r.by && r.by !== "Wis" ? `, asked by ${r.by}` : ""}` : `Chosen by ${r.by ?? "a person"}`}
        {r.at ? ` · ${String(r.at).slice(0, 16).replace("T", " ")}` : ""} · {r.status === "active" ? "approved" : "awaiting approval in Step 2"} · <Link href={itemHref(r.ruleId)} className="underline">rule in the context database</Link>
      </div>
    </div>
  );
}

function TagChip({ rc }: { rc: RootCause }) {
  const t = tintAt(familyOf(rc.tag.family).tint);
  return <Link href={itemHref(rc.tag.id)} className={cx("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium hover:shadow-sm", t.card, t.ink)}>{rc.tag.name}</Link>;
}

// ------------------------------------------------------------------ root causes, grouped by the shared issue
function groupCauses(data: View) {
  const by = new Map<number, RootCause[]>();
  for (const rc of data.rootCauses) for (const c of rc.causes) (by.get(c.issue) ?? by.set(c.issue, []).get(c.issue)!).push(rc);
  const SEV = { high: 0, medium: 1, low: 2 };
  return [...by.entries()].map(([k, tags]) => ({ k, issue: data.issues[k], tags, fix: data.rootCauses.flatMap((r) => r.causes).find((c) => c.issue === k)?.fix ?? "" }))
    .sort((a, b) => SEV[a.issue.severity] - SEV[b.issue.severity] || b.tags.length - a.tags.length);
}

function Causes({ data }: { data: View }) {
  const groups = groupCauses(data);
  const [all, setAll] = useState(false);
  if (!data.extracted) return <p className="rounded-2xl border border-dashed border-paper-edge bg-paper px-4 py-4 text-sm text-ink">No tags yet. <Link href="/steps/context" className="font-medium text-brand-deep underline">Tag & extract information in Step 4</Link>, then come back to see which tags the mess affects.</p>;
  if (!groups.length) return <p className="rounded-2xl border border-paper-line bg-ok-soft px-4 py-4 text-sm text-ink">None of the extracted tags depend on messy data.</p>;
  const shown = all ? groups : groups.slice(0, 6);
  return (
    <div className="space-y-2">
      <p className="text-sm text-ink-soft">Each data problem once, with every extracted tag that inherits it. Fix the problem and all of them benefit.</p>
      <ul className="space-y-2">
        {shown.map((g) => {
          const ct = tintAt(CLUSTER_TINT[data.rootCauses.flatMap((r) => r.causes).find((c) => c.issue === g.k)!.cluster]);
          return (
            <li key={g.k} className="grid gap-2 rounded-2xl border border-paper-line bg-white p-3.5 shadow-card md:grid-cols-[1.4fr_1fr_1fr]">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5"><Badge tone={TONE[g.issue.severity]}>{g.issue.severity}</Badge><span className={cx("rounded-md px-1.5 py-0.5 text-[11px] font-semibold", ct.card, ct.ink)}>{data.clusters.find((c) => c.issues.includes(g.k))?.label}</span><code className="break-all text-xs text-ink">{where(g.issue)}</code></div>
                <p className="mt-1 text-sm text-ink">{g.issue.message}</p>
              </div>
              <div><div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{g.tags.length} {g.tags.length === 1 ? "tag" : "tags"} affected</div><div className="mt-1 flex flex-wrap gap-1">{g.tags.map((rc) => <TagChip key={rc.tag.id} rc={rc} />)}</div></div>
              <div><div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Fix</div><p className="mt-1 text-sm text-ink">{g.fix}</p></div>
            </li>
          );
        })}
      </ul>
      {groups.length > 6 && <Button variant="ghost" onClick={() => setAll((a) => !a)}>{all ? "Show fewer" : `Show all ${groups.length} root causes`}</Button>}
    </div>
  );
}

// ------------------------------------------------------------------ resolve, one issue at a time
function Resolve({ data, start, onSaved }: { data: View; start: number | null; onSaved: () => Promise<void> | void }) {
  const [cluster, setCluster] = useState<string>(start !== null ? data.clusters.find((c) => c.issues.includes(start))?.id ?? "all" : "all");
  const [openOnly, setOpenOnly] = useState(false);
  const order = (cluster === "all" ? data.issues.map((_, k) => k) : data.clusters.find((c) => c.id === cluster)?.issues ?? []).filter((k) => !openOnly || !data.resolutions[data.plans[k].key] || k === start);
  const [at, setAt] = useState(() => Math.max(0, start !== null ? order.indexOf(start) : order.findIndex((k) => !data.resolutions[data.plans[k].key])));
  const k = order[Math.min(at, order.length - 1)];
  const i = k !== undefined ? data.issues[k] : undefined;
  const plan = k !== undefined ? data.plans[k] : undefined;
  const res = plan ? data.resolutions[plan.key] : undefined;
  const [choice, setChoice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => { setChoice(res?.strategy ?? plan?.recommended ?? null); setError(null); }, [k]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!i || !plan) return <p className="rounded-2xl border border-paper-line bg-ok-soft px-4 py-4 text-sm text-ink">Nothing to resolve here.</p>;
  const label = cluster === "all" ? "issues" : `${data.clusters.find((c) => c.id === cluster)!.label.toLowerCase()} issues`;
  // Moving by hand clears the last status; saving keeps it so it still shows on the next issue.
  const move = (to: number) => { setSaved(null); setAt(to); };
  const go = async (opts: { ai?: boolean }) => {
    setBusy(true), setError(null);
    try {
      const r = await api<{ done: string[]; label: string }>("/api/messiness", { method: "POST", json: { op: "resolve", key: plan.key, strategy: choice, ai: !!opts.ai } });
      setSaved(`${opts.ai ? "Wis resolved it: " : "Saved: "}${r.label}`);
      await onSaved();
      if (at < order.length - 1) setAt(at + 1);
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const ex = data.explanations[k];
  const ct = tintAt(CLUSTER_TINT[data.clusters.find((c) => c.issues.includes(k))!.id]);
  return (
    <div className="pb-20">
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="rs-cluster">Cluster</label>
        <select id="rs-cluster" value={cluster} onChange={(e) => { setCluster(e.target.value); move(0); }} className="min-h-[36px] rounded-lg border border-paper-edge bg-white px-2 text-sm text-ink">
          <option value="all">All clusters</option>
          {data.clusters.filter((c) => c.issues.length).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <label className="inline-flex items-center gap-1.5 text-sm text-ink"><input type="checkbox" checked={openOnly} onChange={(e) => { setOpenOnly(e.target.checked); move(0); }} className="accent-brand" /> Unresolved only</label>
        <span className="ml-auto flex items-center gap-1">
          <Button variant="ghost" disabled={at === 0} onClick={() => move(at - 1)}>← Previous</Button>
          <span className="text-sm font-medium text-ink" aria-live="polite">{Math.min(at, order.length - 1) + 1} of {order.length} {label}</span>
          <Button variant="ghost" disabled={at >= order.length - 1} onClick={() => move(at + 1)}>Next →</Button>
        </span>
      </div>
      <article key={k} className="mt-3 rounded-2xl border border-paper-line bg-white p-4 shadow-card animate-stage-in sm:p-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={TONE[i.severity]}>{i.severity}</Badge>
          <span className={cx("rounded-md px-1.5 py-0.5 text-[11px] font-semibold", ct.card, ct.ink)}>{data.clusters.find((c) => c.issues.includes(k))!.label}</span>
          <code className="break-all text-sm font-semibold text-ink">{plan.title}</code>
          {plan.field && <Link href={itemHref(plan.field.id)} className="ml-auto text-sm font-medium text-brand-deep hover:underline">{plan.field.name} in the context database →</Link>}
        </div>
        <p className="mt-2 text-ink">{i.message}</p>
        <div className="mt-3 grid gap-2 rounded-xl bg-paper p-3 text-sm sm:grid-cols-2">
          <p><span className="font-semibold text-ink">How we found it. </span>{ex.how}</p>
          <p><span className="font-semibold text-ink">What it means for answers. </span>{ex.means}</p>
        </div>
        {res && <div className="mt-3"><ResolutionRecord r={res} /></div>}
        <fieldset className="mt-4 space-y-1.5">
          <legend className="mb-1 text-sm font-semibold text-ink">{res ? "Change how it's resolved" : "How should it be resolved?"}</legend>
          {plan.strategies.map((st) => (
            <label key={st.id} className={cx("flex cursor-pointer gap-2 rounded-xl border px-3 py-2 text-sm", choice === st.id ? "border-brand bg-brand-soft" : "border-paper-line hover:bg-paper")}>
              <input type="radio" name="resolve-choice" checked={choice === st.id} onChange={() => setChoice(st.id)} className="mt-1 accent-brand" />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5 font-medium text-ink">{st.label}{st.id === plan.recommended && <span className="rounded-md bg-tint-violet-ink px-1.5 py-0.5 text-[11px] font-semibold text-white">Wis recommends</span>}{res?.strategy === st.id && <span className="rounded-md bg-ok-soft px-1.5 py-0.5 text-[11px] font-semibold text-tint-teal-ink">current</span>}</span>
                <span className="block text-ink">{st.how}</span>
                <span className="block text-xs text-ink-soft">{st.why} <span className="text-ink">Effect: {st.effect}</span></span>
              </span>
              <span className="w-10 shrink-0 text-right text-xs font-semibold text-ink-soft" title="How well it fits">{Math.round(st.score * 100)}</span>
            </label>
          ))}
        </fieldset>
      </article>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-paper-line bg-white/95 px-4 py-3 shadow-lift backdrop-blur" role="region" aria-label="Resolve actions">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1 text-sm" aria-live="polite">{saved ? <span className="text-tint-teal-ink">✓ {saved}</span> : <ErrorNote error={error} />}{!saved && !error && <span className="text-ink-soft">{data.kpis.issuesResolved} of {data.issues.length} resolved</span>}</span>
          {/* Two ways to resolve: let Wis apply its recommendation, or save the fix picked above. Both move on to the next issue. */}
          <Button variant="secondary" disabled={busy} title={`Let Wis apply its recommended fix: ${plan.strategies.find((s) => s.id === plan.recommended)?.label ?? ""}`} onClick={() => go({ ai: true })}>✨ Resolve with AI</Button>
          <Button variant="primary" disabled={busy || !choice} title="Save the fix selected above" onClick={() => go({})}>{busy ? "Saving…" : at < order.length - 1 ? "Save my choice & next →" : "Save my choice"}</Button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ the full list, filterable
function AllIssues({ data, onResolve }: { data: View; onResolve: (k: number) => void }) {
  const [sev, setSev] = useState("all");
  const [table, setTable] = useState("all");
  const [cluster, setCluster] = useState("all");
  const [status, setStatus] = useState("all");
  const decisionFor = (k: number) => data.resolutions[data.plans[k].key];
  const rows = data.issues.map((i, k) => [k, i] as const).filter(([k, i]) =>
    (sev === "all" || i.severity === sev) && (table === "all" || i.source === table) &&
    (cluster === "all" || data.clusters.find((c) => c.id === cluster)?.issues.includes(k)) &&
    (status === "all" || (status === "decided" ? !!decisionFor(k) : !decisionFor(k))));
  const sel = (label: string, value: string, set: (v: string) => void, options: [string, string][]) => (
    <label className="text-xs font-semibold text-ink-soft">{label}
      <select value={value} onChange={(e) => set(e.target.value)} className="mt-1 block min-h-[36px] w-full rounded-lg border border-paper-edge bg-white px-2 text-sm font-normal text-ink">{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    </label>
  );
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {sel("Severity", sev, setSev, [["all", "Any"], ["high", "High"], ["medium", "Medium"], ["low", "Low"]])}
        {sel("Table", table, setTable, [["all", "Any"], ...[...new Set(data.issues.map((i) => i.source))].sort().map((t) => [t, t] as [string, string])])}
        {sel("Cluster", cluster, setCluster, [["all", "Any"], ...data.clusters.map((c) => [c.id, c.label] as [string, string])])}
        {sel("Status", status, setStatus, [["all", "Any"], ["open", "Unresolved"], ["decided", "Resolved"]])}
      </div>
      <p className="text-sm text-ink-soft" aria-live="polite">{rows.length} of {data.issues.length} issues</p>
      <ul className="divide-y divide-paper-line rounded-2xl border border-paper-line bg-white shadow-card">{rows.map(([k, i]) => <IssueRow key={k} k={k} i={i} data={data} onResolve={onResolve} />)}</ul>
    </div>
  );
}

// ------------------------------------------------------------------ health of the extracted knowledge
const KINDS: { kind: HealthIssue["kind"]; label: string; blurb: string }[] = [
  { kind: "dragons", label: "Tables with no context", blurb: "Nothing extracted explains these tables, so answers about them rest on column names alone." },
  { kind: "pending_review", label: "Knowledge waiting for review", blurb: "Learned rules and flagged passages that answers won't use until someone approves them." },
  { kind: "too_long", label: "Too long to send", blurb: "Expensive to send to the AI and hard for it to apply; better split up." },
  { kind: "stale", label: "Possibly out of date", blurb: "Old or long unused; the owner should confirm it still holds." },
  { kind: "orphan", label: "Not linked to anything", blurb: "Only found by a direct match, never through related knowledge." },
];

function Health({ data, onSaved, onExtraction }: { data: View; onSaved: () => Promise<void> | void; onExtraction: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key), setError(null);
    try { await fn(); await onSaved(); } catch (e) { setError(e); } finally { setBusy(null); }
  };
  const settle = (h: HealthIssue, body: Record<string, unknown>) => act(h.title, () => api("/api/health", { method: "POST", json: { key: h.conflictKey, ...body } }));
  const review = (id: string, action: string) => act(id + action, () => api("/api/context", { method: "PATCH", json: { id, action } }));
  const conflicts = data.health.filter((h) => h.kind === "conflict");
  const name = (label: string) => label.replace(/\s*\[.*\]$/, "");
  return (
    <div className="space-y-4">
      <ErrorNote error={error} />
      <section aria-labelledby="conf-h" className="rounded-2xl border border-paper-line bg-white shadow-card">
        <div className="border-b border-paper-line px-4 py-3">
          <h2 id="conf-h" className="font-semibold text-ink">Conflicting definitions <span className="font-normal text-ink-soft">· {conflicts.filter((c) => !c.title.startsWith("Resolved")).length} open</span></h2>
          <p className="text-sm text-ink-soft">Tested, not guessed: both definitions are run on your data and their answers compared.</p>
        </div>
        {!conflicts.length ? <p className="px-4 py-3 text-sm text-tint-teal-ink">No definitions disagree on your data.</p> : (
          <ul className="divide-y divide-paper-line">
            {conflicts.map((h) => {
              const done = h.title.startsWith("Resolved");
              return (
                <li key={h.title} className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={done ? "ok" : "bad"}>{done ? "settled" : "open"}</Badge>
                    <span className="font-medium text-ink">{h.title.replace(/^Resolved: /, "")}</span>
                  </div>
                  {h.evidence && (
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {h.evidence.map((e) => (
                        <div key={e.label} className="rounded-xl bg-paper p-3 text-sm">
                          <div className="text-xs font-semibold text-ink-soft">{e.label}</div>
                          <div className="font-serif text-xl text-ink">{typeof e.value === "number" ? e.value.toLocaleString("en-US", { maximumFractionDigits: 2 }) : String(e.value)}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="mt-2 text-sm text-ink">{done ? "Settled: answers use the resolution below until you undo it." : "The same question gives two different numbers depending on which document you trust. Until it's settled, answers that need it say they don't know or ask which team you mean."}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {!done && h.conflictKey && <>
                      <Button variant="primary" disabled={!!busy} onClick={() => settle(h, { mode: "branch", default_scope: null })}>Branch by scope (each team keeps its own)</Button>
                      {h.fragments.map((id, n) => <Button key={id} className="max-w-full text-left" disabled={!!busy} onClick={() => settle(h, { mode: "prefer", prefer: id })}>Use “{name(h.evidence?.[n]?.label ?? id)}”</Button>)}
                    </>}
                    {done && <Button variant="ghost" disabled={!!busy} onClick={() => settle(h, { mode: "undo" })}>Undo</Button>}
                  </div>
                  {h.evidence && (
                    <details className="mt-2 text-sm">
                      <summary className="cursor-pointer text-ink-soft hover:text-ink">Technical check (for data engineers)</summary>
                      <div className="mt-1 space-y-2">{h.evidence.map((e) => <div key={e.label}><div className="text-xs text-ink-soft">{e.label}</div><Code>{e.sql}</Code></div>)}</div>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {KINDS.map(({ kind, label, blurb }) => {
        const xs = data.health.filter((h) => h.kind === kind);
        if (!xs.length) return null;
        return (
          <details key={kind} open={kind === "dragons" || kind === "pending_review"} className="rounded-2xl border border-paper-line bg-white shadow-card">
            <summary className="cursor-pointer px-4 py-3"><span className="font-semibold text-ink">{label}</span> <span className="text-sm text-ink-soft">· {xs.length} · {blurb}</span></summary>
            <ul className="divide-y divide-paper-line border-t border-paper-line">
              {xs.slice(0, 40).map((h, n) => (
                <li key={`${h.title}-${n}`} className="flex flex-wrap items-center gap-2 px-4 py-2 text-sm">
                  <span className={cx("h-2 w-2 shrink-0 rounded-full", SEV_DOT[h.severity])} aria-hidden />
                  <span className="min-w-0 flex-1"><span className="font-medium text-ink">{h.title.replace(/^Here be dragons: /, "")}</span> <span className="break-words text-ink-soft">{h.kind === "dragons" ? h.fix : h.detail}</span></span>
                  {h.kind === "pending_review" && h.fragments.map((id) => (
                    <span key={id} className="flex gap-1.5">
                      <Button variant="ok" disabled={!!busy} onClick={() => review(id, "approve")}>Approve</Button>
                      <Button variant="danger" disabled={!!busy} onClick={() => review(id, "reject")}>Reject</Button>
                    </span>
                  ))}
                  {h.fragments[0] && h.kind !== "pending_review" && <Link href={`/steps/context?fragment=${encodeURIComponent(h.fragments[0])}`} className="text-xs font-medium text-brand-deep hover:underline">Open →</Link>}
                </li>
              ))}
              {xs.length > 40 && <li className="px-4 py-2 text-xs text-ink-soft">and {xs.length - 40} more</li>}
            </ul>
          </details>
        );
      })}

      <p className="text-sm text-ink-soft">Low-confidence reads and passages that are too short are listed once, in the Extraction & tagging cluster. <button onClick={onExtraction} className="font-medium text-brand-deep hover:underline">Resolve them →</button></p>
      <ModelGaps gaps={data.modelGaps} />
    </div>
  );
}
