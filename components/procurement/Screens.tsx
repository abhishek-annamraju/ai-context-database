"use client";
/**
 * The /procurement-demo screens for every step but Step 6 (see Workbench). Each is a small,
 * live version of the app's page for that step, in procurement terms, driven by the clock:
 * what's selected, loaded or counted depends on how far into the step's scenes we are.
 */
import { AREAS, CATEGORIES, DOCS, SCORECARDS, docOf, type Area, type DocId } from "@/lib/procurement/acme";
import type { Outcome } from "@/lib/procurement/draft";
import type { KB } from "@/lib/procurement/kb";
import type { Flow } from "@/lib/procurement/request";
import { ACT, P_STEPS, type SceneId } from "@/lib/procurement/script";
import { color } from "@/lib/theme";
import { Stream, cx, progress, reveal, useSceneTime } from "./clock";

type OnCite = (doc: DocId, facts: string[]) => void;
const TINT = color.tint as Record<string, { solid: string; soft: string; line: string; ink: string }>;
const state = (x: number) => (x === -Infinity ? "next" : x === Infinity ? "done" : "now");

function Head({ n, sub, children }: { n: number; sub: string; children?: React.ReactNode }) {
  const s = P_STEPS[n - 1];
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-lg lg:h-12 lg:w-12 lg:text-2xl">{s.emoji}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-bold uppercase tracking-widest text-glow">Step {n} of {P_STEPS.length}</p>
        <h2 className="font-serif text-lg font-semibold leading-tight text-ink lg:text-2xl">{s.title}</h2>
        <p className="text-xs text-ink-soft lg:text-sm">{sub}</p>
      </div>
      {children}
    </div>
  );
}

function Panel({ title, x, children, cue }: { title: string; x: number; children: React.ReactNode; cue?: string }) {
  const st = state(x);
  return (
    <section data-cue={cue} className={cx("rounded-2xl border bg-white p-3 transition-opacity duration-500 lg:p-4", st === "now" ? "border-brand/50 shadow-lift" : "border-paper-line", st === "next" && "opacity-45")}>
      <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-soft lg:mb-3 lg:text-sm">{title}{st === "done" && <span className="text-ok">✓</span>}</h3>
      {children}
    </section>
  );
}

const Chip = ({ doc, facts, onCite, cue }: { doc: DocId; facts: string[]; onCite: OnCite; cue?: string }) => (
  <button type="button" data-cue={cue} onClick={(e) => { e.stopPropagation(); onCite(doc, facts); }} className="rounded-full border border-brand/30 bg-white px-1.5 py-px text-[10px] font-semibold text-brand-deep hover:bg-brand-soft">📎 {docOf(doc).short}</button>
);

// ------------------------------------------------------------------ Step 1: procurement needs
const S1: SceneId[] = ["needs-industry", "needs-questions", "needs-terms"];
const INDUSTRIES = [["🏭", "Food manufacturing"], ["💊", "Pharmaceuticals"], ["🚗", "Auto components"], ["🛍️", "Retail"]];
const QUESTIONS = ["Which suppliers can I invite?", "What payment terms apply?", "What price should we target?", "Which clauses must every RFQ carry?", "Who has to approve it?"];

export function NeedsScreen({ scene, onCite }: { scene: SceneId; onCite: OnCite }) {
  const at = useSceneTime(S1, scene);
  const a = at("needs-industry"), b = at("needs-questions"), c = at("needs-terms");
  return (
    <div className="flex flex-col gap-3">
      <Head n={1} sub="Start with what Acme Foods' buyers need to get right, before any document." />
      <div className="grid gap-3 md:grid-cols-3">
        <Panel title="1 · Your industry" x={a}>
          <div className="grid grid-cols-2 gap-2">
            {INDUSTRIES.map(([icon, label], k) => {
              const on = k === 0 && a >= ACT;
              return (
                <div key={label} data-cue={k === 0 ? "industry" : undefined} className={cx("flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-xl border p-2 text-center text-xs font-semibold transition-colors lg:min-h-[96px] lg:text-sm", on ? "border-brand bg-brand-soft text-brand-deep" : "border-paper-line text-ink-soft")}>
                  <span aria-hidden className="text-xl lg:text-3xl">{icon}</span>{label}{on && <span className="sr-only">(selected)</span>}
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {["Packaging", "Ingredients", "Logistics"].map((t, k) => <span key={t} className="rounded-full bg-tint-violet-soft px-2 py-0.5 text-[11px] font-semibold text-tint-violet-ink lg:px-3 lg:text-sm" style={reveal(a, ACT + 350 + 180 * k)}>{t}</span>)}
          </div>
        </Panel>
        <Panel title="2 · What buyers ask" x={b}>
          <ul className="flex flex-col gap-1.5">
            {QUESTIONS.map((q, k) => {
              const on = b >= ACT + k * 450;
              return (
                <li key={q} data-cue={k === 0 ? "question" : undefined} className={cx("flex items-center gap-2 rounded-lg border px-2 py-1.5 text-xs transition-colors lg:py-2.5 lg:text-sm", on ? "border-brand/40 bg-brand-soft/60 text-ink" : "border-paper-line text-ink-soft")}>
                  <span aria-hidden className={cx("grid h-4 w-4 shrink-0 place-items-center rounded border text-[10px] font-bold", on ? "border-brand bg-brand text-white" : "border-paper-edge")}>{on ? "✓" : ""}</span>{q}
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel title="3 · What words mean here" x={c}>
          <p className="mb-1.5 text-sm font-semibold text-ink lg:mb-2.5 lg:text-lg">“Qualified supplier” means…</p>
          {["Anyone who sends a quote", "On the approved list, and passed its last audit"].map((o, k) => {
            const on = k === 1 && c >= ACT;
            return (
              <div key={o} data-cue={k === 1 ? "meaning" : undefined} className={cx("mb-1.5 flex items-center gap-2 rounded-lg border px-2 py-1.5 text-xs transition-colors lg:mb-2.5 lg:py-3 lg:text-sm", on ? "border-brand bg-brand-soft text-brand-deep" : "border-paper-line text-ink-soft")}>
                <span aria-hidden className={cx("h-3.5 w-3.5 shrink-0 rounded-full border-2", on ? "border-brand bg-brand" : "border-paper-edge")} />{o}
              </div>
            );
          })}
          <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-ok lg:text-sm" style={reveal(c, ACT + 400)}>✓ Saved as a rule <Chip doc="policy" facts={["pol.qualified"]} onCite={onCite} /></p>
        </Panel>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Step 2: knowledge model
const S2: SceneId[] = ["model-areas", "model-links"];
const GRAPH: { label: string; area: Area; edge: string; x: number; y: number }[] = [
  { label: "Contract: Supplier B", area: "contract", edge: "signed", x: 200, y: 32 },
  { label: "BOPP packaging film", area: "category", edge: "supplies", x: 330, y: 92 },
  { label: "Price History", area: "price", edge: "priced by", x: 340, y: 210 },
  { label: "Past RFQ #1", area: "event", edge: "won", x: 200, y: 262 },
  { label: "Scorecards", area: "supplier", edge: "rated in", x: 60, y: 210 },
  { label: "Payment Policy", area: "policy", edge: "paid under", x: 66, y: 92 },
];

export function ModelScreen({ scene, kb }: { scene: SceneId; kb: KB }) {
  const at = useSceneTime(S2, scene);
  const a = at("model-areas"), b = at("model-links");
  const counts = Object.fromEntries(AREAS.map((x) => [x.id, kb.facts.filter((f) => f.area === x.id)]));
  return (
    <div className="flex flex-col gap-3">
      <Head n={2} sub="Six areas hold everything a buyer needs; each item links to what it depends on." />
      <div className="grid gap-3 lg:grid-cols-[1.15fr_1fr]">
        <div data-cue="areas" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {AREAS.map((x, k) => {
            const t = TINT[x.tint], n = counts[x.id].length;
            return (
              <div key={x.id} className="rounded-2xl border p-2.5 lg:p-4" style={{ borderColor: t.line, background: t.soft, ...reveal(a, 200 + 140 * k) }}>
                <div className="flex items-center gap-1.5"><span aria-hidden className="text-lg">{x.icon}</span><span className="text-xs font-bold leading-tight lg:text-sm" style={{ color: t.ink }}>{x.label}</span></div>
                <p className="mt-1 font-serif text-2xl font-semibold tabular-nums lg:text-4xl" style={{ color: t.ink }}>{Math.round(n * progress(a, 400 + 140 * k, 900))}<span className="ml-1 font-sans text-[11px] font-medium">facts</span></p>
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug lg:text-[13px]" style={{ color: t.ink }}>{counts[x.id].slice(0, 2).map((f) => f.label).join(" · ")}</p>
              </div>
            );
          })}
        </div>
        <figure data-cue="graph" className={cx("rounded-2xl border border-paper-line bg-white p-2 transition-opacity duration-500", b === -Infinity && "opacity-40")}>
          <figcaption className="px-1 text-xs font-bold uppercase tracking-wider text-ink-soft">How it connects</figcaption>
          <svg viewBox="-12 0 424 290" className="h-auto w-full" role="img" aria-label="Supplier B linked to its contract, the film it supplies, price history, the RFQ it won, its scorecard and the payment policy">
            {GRAPH.map((g, k) => {
              const p = progress(b, ACT + 160 * k, 500);
              const len = Math.hypot(g.x - 200, g.y - 150);
              return (
                <g key={g.label}>
                  <line x1={200} y1={150} x2={g.x} y2={g.y} stroke={TINT[AREAS.find((x) => x.id === g.area)!.tint].solid} strokeWidth={2} strokeDasharray={len} strokeDashoffset={len * (1 - p)} />
                  <text x={(200 + g.x) / 2} y={(150 + g.y) / 2 - 4} textAnchor="middle" fontSize={10} fill={color.ink.soft} style={{ opacity: p }}>{g.edge}</text>
                </g>
              );
            })}
            {GRAPH.map((g, k) => {
              const t = TINT[AREAS.find((x) => x.id === g.area)!.tint];
              const w = g.label.length * 6.4 + 18;
              return (
                <g key={g.label} style={{ opacity: b === -Infinity ? 1 : 0.35 + 0.65 * progress(b, ACT + 160 * k + 300, 300), transition: "opacity 200ms" }}>
                  <rect x={g.x - w / 2} y={g.y - 13} width={w} height={26} rx={13} fill={t.soft} stroke={t.line} />
                  <text x={g.x} y={g.y + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill={t.ink}>{g.label}</text>
                </g>
              );
            })}
            <circle cx={200} cy={150} r={34} fill={color.brand.DEFAULT} />
            <text x={200} y={146} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fff">Supplier</text>
            <text x={200} y={161} textAnchor="middle" fontSize={13} fontWeight={700} fill="#fff">B</text>
          </svg>
        </figure>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Step 3: company documents
const S3: SceneId[] = ["docs-load", "docs-learned", "docs-prices"];
const CARD_ORDER: DocId[] = ["plan", "policy", "payment", "rfq1", "rfq2", "rfq3", "contractB", "contractC", "scorecards", "invoices", "prices"];

function Spark({ id, pts, p, stroke }: { id: string; pts: number[]; p: number; stroke: string }) {
  const lo = Math.min(...pts), hi = Math.max(...pts);
  const d = pts.map((v, k) => `${k ? "L" : "M"}${(k / (pts.length - 1)) * 100},${28 - ((v - lo) / (hi - lo || 1)) * 24}`).join(" ");
  // Drawn left to right as p goes from 0 to 1.
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-8 w-full" aria-hidden>
      <clipPath id={`spark-${id}`}><rect x={0} y={0} width={100 * p} height={30} /></clipPath>
      <path d={d} fill="none" stroke={stroke} strokeOpacity={0.18} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      <path d={d} fill="none" stroke={stroke} strokeWidth={2.5} vectorEffect="non-scaling-stroke" clipPath={`url(#spark-${id})`} />
    </svg>
  );
}

export function DocsScreen({ scene, kb, onSource }: { scene: SceneId; kb: KB; onSource: OnCite }) {
  const at = useSceneTime(S3, scene);
  const a = at("docs-load"), b = at("docs-learned"), c = at("docs-prices");
  const loaded = a >= ACT;
  return (
    <div className="flex flex-col gap-3">
      <Head n={3} sub="Acme Foods Pvt Ltd: a fictional food manufacturer. Every document is synthetic.">
        <button type="button" data-cue="load" className={cx("inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold shadow-sm transition-colors", loaded ? "bg-ok-soft text-ok" : "bg-brand text-white")}>
          {loaded ? `✓ ${DOCS.length} documents loaded` : "Load sample company"}
        </button>
      </Head>
      {!loaded ? (
        <p className="grid min-h-[260px] place-items-center rounded-2xl border-2 border-dashed border-paper-line text-sm text-ink-soft">No documents yet. Load the sample company to start.</p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {CARD_ORDER.map((id, k) => {
            const d = docOf(id);
            const key = kb.facts.filter((f) => f.doc === id && f.key);
            const prices = id === "prices";
            return (
              <button key={id} type="button" data-cue={`doc-${id}`} onClick={() => onSource(id, key.map((f) => f.id))} style={reveal(a, ACT + 110 * k)}
                className={cx("flex min-w-0 flex-col rounded-2xl border border-paper-line bg-white p-2.5 text-left shadow-card transition-colors hover:border-brand/40", prices && "sm:col-span-2")}>
                <span className="flex w-full items-start gap-2">
                  <span aria-hidden className="text-lg leading-none">{d.icon}</span>
                  <span className="min-w-0 flex-1 text-[13px] font-semibold leading-snug text-ink">{d.title}</span>
                  <span className="shrink-0 rounded-full bg-paper-peri px-1.5 py-px text-[10px] font-semibold text-ink-soft">{d.kind}</span>
                </span>
                {prices ? (
                  <span className="mt-1.5 grid w-full grid-cols-3 gap-2">
                    {(["film", "boxes", "cold"] as const).map((cat, j) => {
                      const s = kb.series[cat]!;
                      return (
                        <span key={cat} className="min-w-0">
                          <Spark id={cat} pts={s.points.map((x) => x.price)} p={progress(c, ACT + 200 * j, 1200)} stroke={[color.brand.DEFAULT, color.tint.amber.solid, color.tint.cyan.solid][j]} />
                          <span className="block truncate text-[11px] text-ink" style={reveal(b, ACT + 250 * j)}><b>{["Film", "Boxes", "Cold chain"][j]}</b> Rs {s.points[0].price} → {s.points.at(-1)!.price}</span>
                        </span>
                      );
                    })}
                  </span>
                ) : (
                  <span className="mt-1.5 flex w-full flex-col gap-0.5">
                    {key.slice(0, 2).map((f, j) => (
                      <span key={f.id} className="flex items-start gap-1 text-[11.5px] leading-snug text-ink xl:text-xs">
                        <span aria-hidden className="text-ok" style={{ opacity: b >= ACT + 120 * k + 300 * j ? 1 : 0 }}>•</span>
                        <span><Stream text={f.label} now={b} at={ACT + 120 * k + 300 * j} /></span>
                      </span>
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Step 4: terms & clauses
export function ExtractScreen({ kb, now }: { kb: KB; now: number }) {
  const suppliers = new Set(kb.facts.flatMap((f) => [...f.quote.matchAll(/Supplier ([A-K])\b/g)].map((m) => m[1])));
  const kpis = [
    ["Facts learned", kb.facts.length, "🧠"],
    ["Policy rules", kb.facts.filter((f) => f.area === "policy").length, "📜"],
    ["Contract clauses", kb.facts.filter((f) => f.area === "contract").length, "✍️"],
    ["Suppliers known", suppliers.size, "🤝"],
    ["Price points", Object.values(kb.series).reduce((n, s) => n + (s?.points.length ?? 0), 0), "📈"],
    ["Invoices read", kb.invoices.length, "🧾"],
  ] as const;
  const ex = kb.byId.get("pay.msme")!;
  const lineNo = kb.texts[ex.doc].slice(0, ex.span.start).split("\n").length;
  return (
    <div className="flex flex-col gap-3">
      <Head n={4} sub="Policies, clauses, prices and supplier facts, each tagged and tied to where it came from." />
      <div data-cue="kpis" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {kpis.map(([label, n, icon], k) => (
          <div key={label} className="rounded-2xl border border-paper-line bg-white px-3 py-2.5 shadow-card" style={reveal(now, 150 * k)}>
            <p className="text-[10px] font-bold uppercase tracking-wider text-ink-soft lg:text-xs"><span aria-hidden>{icon}</span> {label}</p>
            <p className="font-serif text-3xl font-semibold tabular-nums text-ink lg:text-5xl">{Math.round(n * progress(now, 200 + 150 * k, 900))}</p>
          </div>
        ))}
      </div>
      <div className="grid items-center gap-2 rounded-2xl border border-paper-line bg-white p-3 md:grid-cols-[1fr_auto_1.6fr]" style={reveal(now, 1300)}>
        <p className="rounded-xl bg-tint-teal-soft px-3 py-2 text-sm font-semibold text-tint-teal-ink lg:py-3 lg:text-lg">🏷️ Fact: {ex.label}</p>
        <span aria-hidden className="text-center text-xl text-ink-soft">→</span>
        <blockquote className="rounded-xl border border-paper-line bg-paper px-3 py-2 text-xs text-ink lg:py-3 lg:text-sm">
          <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-brand-deep">📎 {docOf(ex.doc).title} · line {lineNo}</span>
          <mark className="rounded bg-tint-amber-soft px-0.5 text-ink">{ex.quote}</mark>
        </blockquote>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Step 5: risks & gaps
export function IssuesScreen({ kb, now, onCite }: { kb: KB; now: number; onCite: OnCite }) {
  const issues: { sev: "high" | "medium" | "gap"; text: string; cites: string[] }[] = [];
  for (const s of Object.values(SCORECARDS)) if (!s.passed) issues.push({ sev: "high", text: `Supplier ${s.id} failed its ${s.auditWhen} audit: kept out of RFQs.`, cites: [s.fact, "pol.failed"] });
  for (const i of kb.invoices) if (i.price > i.contractPrice) issues.push({ sev: "medium", text: `Invoice ${i.no} billed Rs ${i.price}/${i.unit}; the contract says Rs ${i.contractPrice}.`, cites: [i.fact, "cb.price"] });
  for (const s of Object.values(SCORECARDS)) if (s.otifMonths) issues.push({ sev: "medium", text: `Supplier ${s.id}'s OTIF has been under 90% for ${s.otifMonths.values.length} months (SLA 95%).`, cites: [s.otifMonths.fact, "cb.sla"] });
  const unscored = [...new Set(Object.values(CATEGORIES).flatMap((c) => c.rfq.bids.filter((b) => !b.disqualified && !SCORECARDS[b.sup]).map((b) => b.sup)))];
  issues.push({ sev: "gap", text: `Suppliers ${unscored.join(", ")} bid before but have no scorecards.`, cites: [] });
  issues.push({ sev: "gap", text: "No resin, kraft paper or diesel index: price-increase claims can't be checked.", cites: ["cb.adjust", "cc.adjust"] });
  const planned = 5;
  const current = [...new Set(Object.values(CATEGORIES).flatMap((c) => [c.rfq.award.sup, ...(c.rfq.award.share ? c.rfq.bids.filter((b) => b.note).map((b) => b.sup) : [])]))];
  const contracts = Object.values(CATEGORIES).flatMap((c) => c.contracts.map((x) => x.sup));
  const known = new Set([...Object.keys(SCORECARDS), ...unscored]);
  const coverage: [string, number, string][] = [
    ["Policies & approvals", 1, "payment, approvals, quotes, sustainability"],
    ["Supplier scorecards", Object.keys(SCORECARDS).length / known.size, `${Object.keys(SCORECARDS).length} of ${known.size} suppliers`],
    ["Contracts on file", contracts.length / current.length, `${contracts.length} of ${current.length} current suppliers`],
    ["Price history", Object.keys(kb.series).length / planned, `${Object.keys(kb.series).length} of ${planned} planned categories`],
    ["Cost indices", 0, "none yet"],
  ];
  const SEV = { high: ["🔴", "Risk", "border-bad/30 bg-bad-soft"], medium: ["🟠", "Check", "border-tint-amber-line bg-tint-amber-soft"], gap: ["🟡", "Gap", "border-paper-line bg-paper"] } as const;
  return (
    <div className="flex flex-col gap-3">
      <Head n={5} sub="What could mislead a draft: risky suppliers, billing problems, and what the documents don't say." />
      <div className="grid gap-3 lg:grid-cols-[1fr_1.5fr]">
        <section className="rounded-2xl border border-paper-line bg-white p-3">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-soft">Coverage</h3>
          {coverage.map(([label, v, note], k) => (
            <div key={label} className="mb-2" style={reveal(now, 120 * k)}>
              <div className="flex justify-between gap-2 text-xs lg:text-sm"><span className="font-semibold text-ink">{label}</span><span className="text-ink-soft">{note}</span></div>
              <span className="mt-1 block h-2 overflow-hidden rounded-full bg-paper-line"><span className={cx("block h-full rounded-full", v >= 0.99 ? "bg-ok" : v > 0 ? "bg-tint-amber-solid" : "bg-bad")} style={{ width: `${Math.max(3, v * 100 * progress(now, 200 + 120 * k, 700))}%` }} /></span>
            </div>
          ))}
        </section>
        <ul data-cue="issues" className="flex flex-col gap-1.5 lg:gap-2">
          {issues.map((x, k) => (
            <li key={x.text} className={cx("flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border px-2.5 py-1.5 text-xs text-ink lg:py-2.5 lg:text-sm", SEV[x.sev][2])} style={reveal(now, 400 + 220 * k)}>
              <span aria-hidden>{SEV[x.sev][0]}</span><span className="text-[10px] font-bold uppercase tracking-wider text-ink-soft">{SEV[x.sev][1]}</span>
              <span className="min-w-0 flex-1">{x.text}</span>
              {DOCS.filter((d) => x.cites.some((c) => kb.byId.get(c)?.doc === d.id)).map((d) => <Chip key={d.id} doc={d.id} facts={x.cites.filter((c) => kb.byId.get(c)?.doc === d.id)} onCite={onCite} />)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Step 7: learn from outcomes
export function LearnScreen({ now, onCite }: { now: number; onCite: OnCite }) {
  const approved = now >= ACT;
  return (
    <div className="flex flex-col gap-3">
      <Head n={7} sub="Buyers' corrections and award outcomes become knowledge the next draft uses." />
      <div className="grid gap-3 lg:grid-cols-2">
        <section className="rounded-2xl border border-paper-line bg-white p-3">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-soft">A buyer&rsquo;s correction</h3>
          <p className="text-[11px] text-ink-soft lg:text-sm">👩‍💼 Packaging buyer, on “RFQ: BOPP packaging film”</p>
          <p className="mt-1 rounded-xl bg-paper px-3 py-2 text-sm text-ink lg:py-3 lg:text-base">“Always invite Supplier A as a second source for film, even with its 6-tonne cap.”</p>
          <div className="mt-2 flex gap-2">
            <button type="button" data-cue="approve" className={cx("min-h-[36px] rounded-xl px-3 text-sm font-semibold transition-colors", approved ? "bg-ok-soft text-ok" : "bg-brand text-white")}>{approved ? "✓ Approved as a rule" : "Approve as a rule"}</button>
            <button type="button" className="min-h-[36px] rounded-xl border border-paper-line px-3 text-sm text-ink-soft">Edit</button>
          </div>
          <div className="mt-2 rounded-xl border border-tint-teal-line bg-tint-teal-soft p-2.5 text-xs text-tint-teal-ink lg:p-3.5 lg:text-sm" style={reveal(now, ACT + 300)}>
            <p><b>When</b> an RFQ is for packaging film <b>→ then</b> invite Supplier A as a second source.</p>
            <p className="mt-1 text-[11px]">Owner: Packaging buyer · Applies to every future film draft</p>
          </div>
        </section>
        <section className="rounded-2xl border border-paper-line bg-white p-3">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-soft">Award outcomes it learned</h3>
          {[
            { text: "RFQ-2026-002 went to Supplier C at Rs 26.80: best score, not lowest price.", doc: "rfq2" as DocId, facts: ["rfq2.award", "rfq2.bidD"] },
            { text: "RFQ-2025-009 was split 70/30 between Supplier B and Supplier A.", doc: "rfq1" as DocId, facts: ["rfq1.award"] },
            { text: "RFQ-2025-011: Supplier J was cheapest but barred for its refrigerant.", doc: "rfq3" as DocId, facts: ["rfq3.bidJ"] },
          ].map((x, k) => (
            <p key={x.text} className="mb-1.5 flex flex-wrap items-center gap-1.5 rounded-xl bg-paper px-2.5 py-1.5 text-xs text-ink lg:mb-2.5 lg:py-3 lg:text-sm" style={reveal(now, 300 + 250 * k)}>
              <span aria-hidden>🏁</span><span className="min-w-0 flex-1">{x.text}</span><Chip doc={x.doc} facts={x.facts} onCite={onCite} />
            </p>
          ))}
        </section>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Step 8: review & roll out
export function LaunchScreen({ kb, out, now }: { kb: KB; out: Record<Flow, Outcome>; now: number }) {
  const live = now >= ACT;
  const items: [boolean, string][] = [
    [true, `${kb.facts.length} facts, each linked to its source line`],
    [true, "Policies: approvals, quotes, payment terms, sustainability"],
    [true, `5 scorecards, 3 past RFQs, 2 contracts, ${kb.invoices.length} invoices`],
    [true, `Sample RFQ: company fit ${out.rfq.score.grounded}/10 (generic AI: ${out.rfq.score.generic}/10)`],
    [true, `Sample negotiation: ${out.neg.score.grounded}/10 (generic AI: ${out.neg.score.generic}/10)`],
    [false, "2 data gaps assigned: cost indices (Finance), scorecards for new bidders (Supplier Quality)"],
  ];
  return (
    <div className="flex flex-col gap-3">
      <Head n={8} sub="Know what it knows, and what it doesn't, before buyers rely on it." />
      <section className="rounded-2xl border border-paper-line bg-white p-3">
        <ul className="flex flex-col gap-1.5 lg:gap-3">
          {items.map(([ok, text], k) => (
            <li key={text} className="flex items-center gap-2 text-sm text-ink lg:text-base" style={reveal(now, 120 * k)}>
              <span aria-hidden className={cx("grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white", ok ? "bg-ok" : "bg-tint-amber-solid")}>{ok ? "✓" : "!"}</span>{text}
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" data-cue="rollout" className={cx("min-h-[40px] rounded-xl px-4 text-sm font-semibold shadow-sm transition-colors", live ? "bg-ok-soft text-ok" : "bg-brand text-white")}>{live ? "✓ Live for the procurement team" : "Roll out to buyers"}</button>
          <span className="text-xs text-ink-soft" style={reveal(now, ACT + 300)}>Gaps stay visible in every draft until someone fills them.</span>
        </div>
      </section>
    </div>
  );
}
