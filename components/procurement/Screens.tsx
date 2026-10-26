"use client";
/**
 * The /procurement-demo screens for every step but Step 6 (see Workbench). Each is a small,
 * live version of the app's page for that step, on Acme Foods' procurement knowledge, driven by
 * the clock: what's selected, opened or counted depends on how far into the step's scenes we are.
 */
import { AREAS, CATEGORIES, DOCS, SCORECARDS, SYSTEMS, docOf, type Area, type DocId } from "@/lib/procurement/acme";
import type { Outcome } from "@/lib/procurement/draft";
import type { KB } from "@/lib/procurement/kb";
import type { Flow } from "@/lib/procurement/request";
import { ACT, HINT, HINT_MS, P_STEPS, type SceneId } from "@/lib/procurement/script";
import { color } from "@/lib/theme";
import { Stream, cx, progress, reveal, useSceneTime } from "@/components/demo-player/clock";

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

// ------------------------------------------------------------------ Step 3: connect sources & see what's inside
const S3: SceneId[] = ["src-open", "src-doc", "src-table"];
const kbSize = (t: string) => `${(new Blob([t]).size / 1024).toFixed(1)} KB`;

/** A document with some of its passages marked. */
function Marked({ text, spans, cue }: { text: string; spans: { start: number; end: number }[]; cue?: string }) {
  const parts: React.ReactNode[] = [];
  let at = 0;
  spans.forEach((sp, k) => {
    parts.push(text.slice(at, sp.start));
    parts.push(<mark key={k} data-cue={k === 0 ? cue : undefined} className="rounded bg-tint-amber-soft px-0.5 text-ink ring-1 ring-tint-amber-line">{text.slice(sp.start, sp.end)}</mark>);
    at = sp.end;
  });
  parts.push(text.slice(at));
  return <>{parts}</>;
}

export function SourcesScreen({ scene, kb, onSource }: { scene: SceneId; kb: KB; onSource: OnCite }) {
  const at = useSceneTime(S3, scene);
  const a = at("src-open"), b = at("src-doc"), c = at("src-table");
  // What's open: nothing, then the contract repository, then the market price feed.
  const open = c >= ACT ? "market" : a >= ACT ? "contracts" : null;
  const sys = SYSTEMS.find((x) => x.id === open);
  const marked = b >= 300 ? [kb.byId.get("cb.adjust")!.span] : [];
  const rows = kb.texts.prices.trim().split("\n");
  return (
    <div className="flex flex-col gap-3">
      <Head n={3} sub="Where Acme Foods' procurement knowledge lives: six systems, each with its own connector." />
      <div className="grid gap-3 lg:grid-cols-[1fr_1.2fr]">
        <div className="grid grid-cols-2 content-start gap-2">
          {SYSTEMS.map((x) => (
            <button key={x.id} type="button" data-cue={`sys-${x.id}`} onClick={() => onSource(x.docs[0], kb.facts.filter((f) => f.doc === x.docs[0] && f.key).map((f) => f.id))}
              className={cx("flex min-w-0 flex-col gap-1 rounded-2xl border bg-white p-2.5 text-left shadow-card transition-colors lg:p-3", open === x.id ? "border-brand ring-2 ring-brand/20" : "border-paper-line hover:border-brand/40")}>
              <span className="flex items-center gap-2"><span aria-hidden className="text-xl lg:text-2xl">{x.icon}</span><span className="min-w-0 text-[13px] font-semibold leading-tight text-ink lg:text-sm">{x.name}</span></span>
              <span className="flex flex-wrap gap-1 text-[10px] font-semibold">
                <span className="rounded-full bg-paper-peri px-1.5 py-px text-ink-soft">{x.kind} · {x.connector}</span>
                <span className={cx("rounded-full px-1.5 py-px", x.status === "Streaming" ? "bg-tint-cyan-soft text-tint-cyan-ink" : "bg-ok-soft text-ok")}>● {x.status}</span>
              </span>
              <span className="text-[11px] text-ink-soft">{x.docs.length} {x.docs.length > 1 ? "items" : "item"} · {x.sync}</span>
            </button>
          ))}
        </div>
        <section data-cue="viewer" className="flex min-h-[260px] min-w-0 flex-col overflow-hidden rounded-2xl border border-paper-line bg-white">
          {!sys ? (
            <p className="m-auto p-6 text-center text-sm text-ink-soft">Open a system to see what&rsquo;s inside.</p>
          ) : (
            <>
              <header className="flex items-center gap-2 border-b border-paper-line bg-paper px-3 py-2 animate-demo-fade">
                <span aria-hidden className="text-lg">{sys.icon}</span>
                <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{sys.name}</h3>
                <span className="text-[11px] text-ink-soft">{sys.kind} · {sys.connector}</span>
              </header>
              <ul className="border-b border-paper-line text-xs">
                {sys.docs.map((id, k) => (
                  <li key={id} className={cx("flex items-center gap-2 px-3 py-1.5", k === 0 ? "bg-brand-soft/60 font-semibold text-ink" : "text-ink-soft")} style={reveal(open === "market" ? c : a, ACT + 150 * k)}>
                    <span aria-hidden>{docOf(id).icon}</span><span className="min-w-0 flex-1 truncate font-mono text-[11px]">{docOf(id).file}</span><span>{kbSize(kb.texts[id])}</span>
                  </li>
                ))}
              </ul>
              {sys.id === "market" ? (
                <div className="min-h-0 flex-1 overflow-auto p-2" style={reveal(c, ACT + 300)}>
                  <table className="w-full text-left text-[11px] lg:text-xs">
                    <thead><tr className="text-ink-soft">{rows[0].split(",").slice(0, 4).map((h) => <th key={h} className="px-2 py-1 font-semibold">{h}</th>)}</tr></thead>
                    <tbody>
                      {rows.slice(1, 9).map((r) => <tr key={r} className="border-t border-paper-line text-ink">{r.split(",").slice(0, 4).map((v, k) => <td key={k} className="px-2 py-1 tabular-nums">{v}</td>)}</tr>)}
                      <tr className="border-t border-paper-line text-ink-soft"><td colSpan={4} className="px-2 py-1">… {rows.length - 9} more rows · 3 items × 12 months</td></tr>
                    </tbody>
                  </table>
                </div>
              ) : (
                <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap p-3 font-sans text-[11.5px] leading-relaxed text-ink lg:max-h-[340px] lg:text-xs" style={reveal(a, ACT + 300)}>
                  <Marked text={kb.texts[sys.docs[0]]} spans={marked} cue="passage" />
                </pre>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Step 4: tag & extract information
const S4: SceneId[] = ["ex-run", "ex-kpis", "ex-docs", "ex-graph"];
const CARD_ORDER: DocId[] = ["plan", "policy", "payment", "rfq1", "rfq2", "rfq3", "contractB", "contractC", "scorecards", "invoices", "prices"];
const VIEWS: [SceneId, string][] = [["ex-kpis", "📊 KPIs"], ["ex-docs", "📄 By document"], ["ex-graph", "🕸️ Knowledge graph"]];
/** Which facts answer each of the buyers' questions from Step 1. */
const COVERS = [["pol.qualified", "sc.D"], ["pay.std", "pay.msme"], ["ph.film", "ph.boxes"], ["pol.coc", "pol.index"], ["pol.approval"]];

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

export function ExtractScreen({ scene, kb, onSource, onScene }: { scene: SceneId; kb: KB; onSource: OnCite; onScene: (s: SceneId) => void }) {
  const at = useSceneTime(S4, scene);
  const r = at("ex-run");
  const read = r === Infinity ? DOCS.length : Math.max(0, Math.min(DOCS.length, Math.floor((r - ACT) / 160)));
  const done = read === DOCS.length;
  const view = scene === "ex-run" ? null : scene;
  return (
    <div className="flex flex-col gap-3">
      <Head n={4} sub="Reads every source, pulls out the facts that matter for buying, tags them and links them.">
        <button type="button" data-cue="extract" className={cx("inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold shadow-sm transition-colors", done ? "bg-ok-soft text-ok" : "bg-brand text-white")}>
          {done ? `✓ ${kb.facts.length} facts from ${DOCS.length} sources` : r >= ACT ? `Extracting… ${read}/${DOCS.length}` : "✨ Extract"}
        </button>
      </Head>
      {view ? (
        <>
          <div role="tablist" aria-label="Extraction views" className="inline-flex w-fit rounded-xl bg-paper-peri p-1">
            {VIEWS.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={view === id} onClick={() => onScene(id)} className={cx("min-h-[32px] rounded-lg px-3 text-xs font-semibold lg:text-sm", view === id ? "bg-white text-brand-deep shadow-sm" : "text-ink-soft hover:text-ink")}>{label}</button>
            ))}
          </div>
          {view === "ex-kpis" && <Kpis kb={kb} now={at("ex-kpis")} />}
          {view === "ex-docs" && <DocCards kb={kb} now={at("ex-docs")} onSource={onSource} />}
          {view === "ex-graph" && <FactGraph kb={kb} now={at("ex-graph")} />}
        </>
      ) : (
        <ul className="grid gap-1.5 rounded-2xl border border-paper-line bg-white p-3 sm:grid-cols-2 lg:grid-cols-3">
          {DOCS.map((d, k) => (
            <li key={d.id} className={cx("flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors lg:text-sm", k < read ? "bg-ok-soft/60 text-ink" : "text-ink-soft")}>
              <span aria-hidden className="w-4 text-center font-bold text-ok">{k < read ? "✓" : "·"}</span><span aria-hidden>{d.icon}</span><span className="min-w-0 truncate">{d.title}</span>
              {k < read && <span className="ml-auto shrink-0 text-[11px] text-ink-soft">{kb.facts.filter((f) => f.doc === d.id).length} facts</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Ten KPIs for what extraction found, as on the app's Step 4. */
function Kpis({ kb, now }: { kb: KB; now: number }) {
  const suppliers = new Set(kb.facts.flatMap((f) => [...f.quote.matchAll(/Supplier ([A-K])\b/g)].map((m) => m[1])));
  const rows = Object.values(kb.series).reduce((n, s) => n + (s?.points.length ?? 0), 0) + kb.invoices.length;
  const lean = 1 - kb.facts.reduce((n, f) => n + f.label.length, 0) / kb.facts.reduce((n, f) => n + f.quote.length, 0);
  const mismatched = kb.invoices.filter((i) => i.price > i.contractPrice).length;
  const covered = COVERS.filter((ids) => ids.every((id) => kb.byId.has(id))).length;
  const kpis: [string, number, string, string][] = [
    ["Sources read", DOCS.length, "", "📥"],
    ["Table rows", rows, "2 tables", "🧮"],
    ["Facts", kb.facts.length, "tagged", "🏷️"],
    ["Entities", suppliers.size + 3, `${suppliers.size} suppliers, 3 categories`, "🤝"],
    ["Relationships", kb.memory.links.length, "links", "🔗"],
    ["Traceability", Math.round((100 * kb.facts.filter((f) => f.span.start >= 0).length) / kb.facts.length), "% to a source line", "📎"],
    ["Validation", kb.invoices.length, `invoices checked, ${mismatched} flagged`, "✅"],
    ["Rules & clauses", kb.facts.filter((f) => f.area === "policy" || f.area === "contract").length, "policy and contract", "📜"],
    ["Lean text", Math.round(lean * 100), "% fewer words", "✂️"],
    ["Questions covered", covered, `of ${COVERS.length} buyer questions`, "🎯"],
  ];
  return (
    <div data-cue="kpis" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {kpis.map(([label, n, note, icon], k) => (
        <div key={label} className="rounded-2xl border border-paper-line bg-white px-3 py-2.5 shadow-card" style={reveal(now, 100 * k)}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-ink-soft lg:text-xs"><span aria-hidden>{icon}</span> {label}</p>
          <p className="font-serif text-3xl font-semibold tabular-nums text-ink lg:text-4xl">{Math.round(n * progress(now, 150 + 100 * k, 800))}</p>
          {note && <p className="text-[11px] text-ink-soft">{note}</p>}
        </div>
      ))}
    </div>
  );
}

/** Each document, with the key facts learned from it. */
function DocCards({ kb, now, onSource }: { kb: KB; now: number; onSource: OnCite }) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {CARD_ORDER.map((id, k) => {
        const d = docOf(id);
        const key = kb.facts.filter((f) => f.doc === id && f.key);
        const prices = id === "prices";
        return (
          <button key={id} type="button" data-cue={`doc-${id}`} onClick={() => onSource(id, key.map((f) => f.id))} style={reveal(now, 80 * k)}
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
                      <Spark id={cat} pts={s.points.map((x) => x.price)} p={progress(now, 600 + 200 * j, 1200)} stroke={[color.brand.DEFAULT, color.tint.amber.solid, color.tint.cyan.solid][j]} />
                      <span className="block truncate text-[11px] text-ink"><b>{["Film", "Boxes", "Cold chain"][j]}</b> Rs {s.points[0].price} → {s.points.at(-1)!.price}</span>
                    </span>
                  );
                })}
              </span>
            ) : (
              <span className="mt-1.5 flex w-full flex-col gap-0.5">
                {key.slice(0, 2).map((f, j) => (
                  <span key={f.id} className="flex items-start gap-1 text-[11.5px] leading-snug text-ink xl:text-xs">
                    <span aria-hidden className="text-ok" style={{ opacity: now >= 300 + 100 * k + 300 * j ? 1 : 0 }}>•</span>
                    <span><Stream text={f.label} now={now} at={300 + 100 * k + 300 * j} /></span>
                  </span>
                ))}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** The knowledge graph around one supplier: what it was found to be linked to, and where each fact came from. */
const GRAPH_SEARCH = "Supplier B";
const B_FACTS = ["cb.price", "cb.adjust", "cb.penalty", "sc.B.otif", "rfq1.award", "rfq1.notes", "inv.INV-B-2609", "sc.B"];
function FactGraph({ kb, now }: { kb: KB; now: number }) {
  const typed = now === Infinity ? GRAPH_SEARCH.length : Math.max(0, Math.min(GRAPH_SEARCH.length, Math.floor((now - ACT) / 55)));
  const shown = typed === GRAPH_SEARCH.length;
  const start = ACT + GRAPH_SEARCH.length * 55 + 200;
  const facts = B_FACTS.map((id) => kb.byId.get(id)!).filter(Boolean);
  const cx0 = 270, cy0 = 150;
  return (
    <div className="flex flex-col gap-2">
      <div data-cue="graph-search" className="flex h-10 max-w-md items-center gap-2 rounded-xl border border-paper-line bg-white px-3 text-sm text-ink shadow-sm">
        <span aria-hidden>🔎</span><span>{GRAPH_SEARCH.slice(0, typed)}</span>{!shown && <span aria-hidden className="h-[1.1em] w-[2px] bg-ink animate-demo-caret" />}
      </div>
      <figure className="rounded-2xl border border-paper-line bg-white p-2">
        <svg viewBox="-40 0 620 300" className="h-auto max-h-[420px] w-full" role="img" aria-label={`Knowledge graph around ${GRAPH_SEARCH}: ${facts.map((f) => f.label).join("; ")}`}>
          {facts.map((f, k) => {
            const ang = -Math.PI / 2 + (k / facts.length) * Math.PI * 2;
            const x = cx0 + Math.cos(ang) * 205, y = cy0 + Math.sin(ang) * 112;
            const t = TINT[AREAS.find((a) => a.id === f.area)!.tint];
            const label = f.label.length > 34 ? `${f.label.slice(0, 33)}…` : f.label;
            const w = label.length * 5.7 + 18;
            const p = progress(now, start + 150 * k, 400);
            return (
              <g key={f.id} style={{ opacity: shown ? 0.15 + 0.85 * p : 0 }}>
                <line x1={cx0} y1={cy0} x2={x} y2={y} stroke={t.solid} strokeWidth={1.6} />
                <text x={(cx0 + x) / 2} y={(cy0 + y) / 2 - 3} textAnchor="middle" fontSize={9} fill={color.ink.soft}>{docOf(f.doc).short}</text>
                <rect x={x - w / 2} y={y - 12} width={w} height={24} rx={12} fill={t.soft} stroke={t.line} />
                <text x={x} y={y + 4} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={t.ink}>{label}</text>
              </g>
            );
          })}
          <g style={{ opacity: shown ? 1 : 0.2 }}>
            <circle cx={cx0} cy={cy0} r={36} fill={color.brand.DEFAULT} />
            <text x={cx0} y={cy0 - 3} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fff">Supplier</text>
            <text x={cx0} y={cy0 + 13} textAnchor="middle" fontSize={14} fontWeight={700} fill="#fff">B</text>
          </g>
        </svg>
      </figure>
    </div>
  );
}

// ------------------------------------------------------------------ Step 5: messiness, health & readiness
const S5: SceneId[] = ["hr-score", "hr-resolve", "hr-conflict"];

export function HealthScreen({ scene, kb, onCite }: { scene: SceneId; kb: KB; onCite: OnCite }) {
  const at = useSceneTime(S5, scene);
  const a = at("hr-score"), b = at("hr-resolve"), c = at("hr-conflict");
  const fixed = b >= ACT, settled = c >= ACT;
  const over = kb.invoices.filter((i) => i.price > i.contractPrice);
  const owed = over.reduce((n, i) => n + (i.price - i.contractPrice) * i.qty, 0);
  const unscored = [...new Set(Object.values(CATEGORIES).flatMap((x) => x.rfq.bids.filter((bid) => !bid.disqualified && !SCORECARDS[bid.sup]).map((bid) => bid.sup)))];
  const failed = Object.values(SCORECARDS).filter((x) => !x.passed);
  const issues: { id: string; sev: "high" | "medium" | "gap"; text: string; cites: string[]; done: string | null }[] = [
    ...failed.map((x) => ({ id: `audit-${x.id}`, sev: "high" as const, text: `Supplier ${x.id} failed its ${x.auditWhen} audit, yet bid in a past RFQ.`, cites: [x.fact, "pol.failed"], done: "Kept out of RFQs by policy" })),
    ...over.map((i) => ({ id: "invoice", sev: "medium" as const, text: `${i.no} billed Rs ${i.price}/${i.unit}; the contract says Rs ${i.contractPrice}.`, cites: [i.fact, "cb.price"], done: fixed ? `AI: use the contract price, Rs ${i.contractPrice}, and recover Rs ${owed.toLocaleString("en-US")}` : null })),
    { id: "scorecards", sev: "gap", text: `Suppliers ${unscored.join(", ")} bid before but have no scorecards.`, cites: [], done: null },
    { id: "index", sev: "gap", text: "No resin, kraft paper or diesel index: price claims can't be checked.", cites: ["cb.adjust", "cc.adjust"], done: null },
  ];
  // Readiness from six parts, weighted as in the app's Step 5.
  const resolved = issues.filter((x) => x.done).length;
  const parts: [string, number, number][] = [
    ["Buyers' questions covered", 30, COVERS.filter((ids) => ids.every((id) => kb.byId.has(id))).length / COVERS.length],
    ["Data issues resolved", 25, resolved / issues.length],
    ["Conflicting values settled", 15, settled ? 1 : 0],
    ["Tables explained", 10, 1],
    ["Facts traced to a source", 10, kb.facts.filter((f) => f.span.start >= 0).length / kb.facts.length],
    ["Approved version", 10, 0],
  ];
  const score = Math.round(parts.reduce((n, [, w, v]) => n + w * v, 0));
  const shown = Math.round(score * progress(a, 200, 900));
  const SEV = { high: ["🔴", "Risk"], medium: ["🟠", "Check"], gap: ["🟡", "Gap"] } as const;
  const amend = kb.byId.get("cc.amend")!, signed = kb.byId.get("cc.price")!;
  return (
    <div className="flex flex-col gap-3">
      <Head n={5} sub="Finds what could mislead a draft, lets you resolve it, and shows how ready the knowledge is." />
      <div className="grid gap-3 lg:grid-cols-[0.85fr_1.4fr]">
        <section data-cue="readiness" className="rounded-2xl border border-paper-line bg-white p-3 lg:p-4">
          <div className="flex items-center gap-3">
            <svg viewBox="0 0 80 80" className="h-20 w-20 shrink-0 lg:h-24 lg:w-24" role="img" aria-label={`Readiness ${score} out of 100`}>
              <circle cx={40} cy={40} r={32} fill="none" stroke={color.paper.line} strokeWidth={8} />
              <circle cx={40} cy={40} r={32} fill="none" stroke={color.brand.DEFAULT} strokeWidth={8} strokeLinecap="round" pathLength={100} strokeDasharray={`${shown} 100`} transform="rotate(-90 40 40)" style={{ transition: "stroke-dasharray 400ms" }} />
              <text x={40} y={46} textAnchor="middle" fontSize={20} fontWeight={700} fill={color.ink.DEFAULT}>{shown}</text>
            </svg>
            <div><p className="text-xs font-bold uppercase tracking-wider text-ink-soft">Readiness</p><p className="text-sm text-ink lg:text-base">Ready to draft, with gaps shown.</p></div>
          </div>
          <ul className="mt-2 flex flex-col gap-1.5">
            {parts.map(([label, w, v]) => (
              <li key={label} className="text-xs lg:text-sm">
                <span className="flex justify-between gap-2"><span className="text-ink">{label}</span><span className="tabular-nums text-ink-soft">{Math.round(w * v)}/{w}</span></span>
                <span className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-paper-line"><span className={cx("block h-full rounded-full transition-[width] duration-500", v >= 0.99 ? "bg-ok" : v > 0 ? "bg-tint-amber-solid" : "bg-bad")} style={{ width: `${Math.max(3, v * 100)}%` }} /></span>
              </li>
            ))}
          </ul>
        </section>
        <div className="flex min-w-0 flex-col gap-2">
          <ul data-cue="issues" className="flex flex-col gap-1.5">
            {issues.map((x) => (
              <li key={x.id} className={cx("rounded-xl border px-2.5 py-1.5 text-xs text-ink lg:py-2 lg:text-sm", x.done ? "border-ok/30 bg-ok-soft/50" : x.sev === "gap" ? "border-paper-line bg-paper" : "border-tint-amber-line bg-tint-amber-soft")}>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span aria-hidden>{x.done ? "✅" : SEV[x.sev][0]}</span><span className="text-[10px] font-bold uppercase tracking-wider text-ink-soft">{x.done ? "Resolved" : x.sev === "gap" ? "Needs data" : SEV[x.sev][1]}</span>
                  <span className="min-w-0 flex-1">{x.text}</span>
                  {DOCS.filter((d) => x.cites.some((id) => kb.byId.get(id)?.doc === d.id)).map((d) => <Chip key={d.id} doc={d.id} facts={x.cites.filter((id) => kb.byId.get(id)?.doc === d.id)} onCite={onCite} />)}
                </span>
                {x.done && <span className="mt-0.5 block text-[11px] font-semibold text-ok lg:text-xs">✓ {x.done}</span>}
                {x.id === "invoice" && !x.done && (
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    <button type="button" data-cue="resolve-ai" className="min-h-[30px] rounded-lg bg-brand px-3 text-xs font-semibold text-white">✨ Resolve with AI</button>
                    <button type="button" className="min-h-[30px] rounded-lg border border-paper-line bg-white px-3 text-xs font-semibold text-ink">Choose myself</button>
                  </span>
                )}
              </li>
            ))}
          </ul>
          <section className="rounded-2xl border border-paper-line bg-white p-3 text-xs lg:text-sm">
            <h3 className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-soft lg:text-xs">⚔️ Conflicting values · Supplier C&rsquo;s current price</h3>
            <div className="grid gap-1.5 sm:grid-cols-2">
              <p className={cx("rounded-lg border px-2 py-1.5", settled ? "border-paper-line text-ink-soft line-through" : "border-paper-line text-ink")}>Rs 26.80 a box <Chip doc={signed.doc} facts={[signed.id]} onCite={onCite} /></p>
              <p className={cx("rounded-lg border px-2 py-1.5 text-ink", settled ? "border-ok bg-ok-soft/60" : "border-paper-line")}>Rs 27.50 a box, from 1 May 2026 <Chip doc={amend.doc} facts={[amend.id]} onCite={onCite} /></p>
            </div>
            {settled
              ? <p className="mt-1.5 font-semibold text-ok">✓ Settled: the newest value wins. Drafts use Rs 27.50.</p>
              : <span className="mt-1.5 flex flex-wrap gap-1.5"><button type="button" data-cue="prefer" className="min-h-[30px] rounded-lg bg-brand px-3 text-xs font-semibold text-white">Prefer the newest</button><button type="button" className="min-h-[30px] rounded-lg border border-paper-line bg-white px-3 text-xs font-semibold text-ink">Keep both, by date</button></span>}
          </section>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Step 7: learning & memory
const S7: SceneId[] = ["lm-mark", "lm-approve", "lm-reuse"];

export function LearnScreen({ scene, onCite }: { scene: SceneId; onCite: OnCite }) {
  const at = useSceneTime(S7, scene);
  const a = at("lm-mark"), b = at("lm-approve"), c = at("lm-reuse");
  const down = a >= ACT;
  const typed = a === Infinity ? HINT.length : Math.max(0, Math.min(HINT.length, Math.floor((a - ACT - 400) / HINT_MS)));
  const approved = b >= ACT;
  return (
    <div className="flex flex-col gap-3">
      <Head n={7} sub="A buyer's correction, once approved, becomes a rule every later draft follows." />
      <div className="grid gap-3 lg:grid-cols-2">
        <section className="rounded-2xl border border-paper-line bg-white p-3 lg:p-4">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-soft lg:text-sm">Feedback on a draft</h3>
          <p className="text-[11px] text-ink-soft lg:text-xs">👷 Logistics buyer, on “RFQ: Cold-chain logistics”</p>
          <div className="mt-1 rounded-xl border-l-4 border-tint-amber-solid bg-tint-amber-soft px-3 py-2 text-sm text-tint-amber-ink">Price: linked to the diesel price index, with a cap on each revision. Your documents don&rsquo;t set the cap: agree one before sending.</div>
          <div className="mt-2 flex items-center gap-2">
            <button type="button" aria-label="Good line" className="grid h-9 w-9 place-items-center rounded-lg border border-paper-line text-base">👍</button>
            <button type="button" aria-label="Wrong line" data-cue="thumbs-down" className={cx("grid h-9 w-9 place-items-center rounded-lg border text-base transition-colors", down ? "border-bad bg-bad-soft" : "border-paper-line")}>👎</button>
            {down && <span className="text-xs font-semibold text-bad">Marked wrong</span>}
          </div>
          <div className="mt-2 flex min-h-[40px] items-center rounded-xl border border-paper-line bg-paper px-3 text-sm text-ink" style={reveal(a, ACT + 300)}>
            <span className="mr-2 text-[10px] font-bold uppercase tracking-wider text-ink-soft">Hint</span>{HINT.slice(0, typed)}{a !== Infinity && typed < HINT.length && <span aria-hidden className="ml-px inline-block h-[1.1em] w-[2px] bg-ink animate-demo-caret" />}
          </div>
          <div className="mt-2 flex gap-2" style={reveal(b === -Infinity ? -Infinity : Infinity, 0)}>
            <button type="button" data-cue="approve" className={cx("min-h-[36px] rounded-xl px-3 text-sm font-semibold transition-colors", approved ? "bg-ok-soft text-ok" : "bg-brand text-white")}>{approved ? "✓ Approved as a rule" : "Approve as a rule"}</button>
            <button type="button" className="min-h-[36px] rounded-xl border border-paper-line px-3 text-sm text-ink-soft">Edit</button>
          </div>
          <div className="mt-2 rounded-xl border border-tint-teal-line bg-tint-teal-soft p-2.5 text-xs text-tint-teal-ink lg:p-3.5 lg:text-sm" style={reveal(b, ACT + 300)}>
            <p><b>When</b> a cold-chain contract is drafted <b>→ then</b> link the price to the diesel index, capped at 3% a quarter.</p>
            <p className="mt-1 text-[11px] lg:text-xs">Owner: Logistics buyer · Source: buyer correction</p>
          </div>
        </section>
        <section className="flex flex-col gap-2 rounded-2xl border border-paper-line bg-white p-3 lg:p-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-ink-soft lg:text-sm">Memory</h3>
          <div data-cue="reuse" className="rounded-xl border border-paper-line p-2.5" style={reveal(c, 200)}>
            <p className="text-[10px] font-bold uppercase tracking-wider text-ink-soft">Next cold-chain draft</p>
            <p className="mt-1 rounded-lg bg-tint-teal-soft/70 px-2 py-1.5 text-sm text-ink">Price: linked to the diesel price index, capped at 3% a quarter. <span className="rounded-full bg-tint-teal-solid px-1.5 py-px text-[10px] font-semibold text-white">✓ Learned rule</span></p>
          </div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-ink-soft lg:text-xs">Award outcomes it remembers</p>
          {[
            { text: "RFQ-2026-002 went to Supplier C at Rs 26.80: best score, not lowest price.", doc: "rfq2" as DocId, facts: ["rfq2.award", "rfq2.bidD"] },
            { text: "RFQ-2025-009 was split 70/30 between Supplier B and Supplier A.", doc: "rfq1" as DocId, facts: ["rfq1.award"] },
            { text: "RFQ-2025-011: Supplier J was cheapest but barred for its refrigerant.", doc: "rfq3" as DocId, facts: ["rfq3.bidJ"] },
          ].map((x) => (
            <p key={x.text} className="flex flex-wrap items-center gap-1.5 rounded-xl bg-paper px-2.5 py-1.5 text-xs text-ink lg:text-sm">
              <span aria-hidden>🏁</span><span className="min-w-0 flex-1">{x.text}</span><Chip doc={x.doc} facts={x.facts} onCite={onCite} />
            </p>
          ))}
        </section>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Step 8: review & launch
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
          <button type="button" data-cue="launch-btn" className={cx("min-h-[40px] rounded-xl px-4 text-sm font-semibold shadow-sm transition-colors", live ? "bg-ok-soft text-ok" : "bg-brand text-white")}>{live ? "✓ Ready to launch" : "Mark ready to launch"}</button>
          <span className="text-xs text-ink-soft" style={reveal(now, ACT + 300)}>Gaps stay visible in every draft until someone fills them.</span>
        </div>
      </section>
    </div>
  );
}
