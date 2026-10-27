"use client";
/**
 * Step 2 · Context database, shaped like the app's Step 2: the six areas with what needs
 * attention, the review deck (keep or set aside, card by card), the model map, and the review
 * that approves a version. Everything on it is worked out from Keyline's records.
 */
import { useMemo, type CSSProperties } from "react";
import { Icon } from "@/components/Icon";
import { cx, progress, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import { SOURCES } from "@/lib/demos/revenue/data";
import type { RevenueKB } from "@/lib/demos/revenue/kb";
import type { Role } from "@/lib/demos/revenue/roles";
import { STEP_SCENES, type RSceneId } from "@/lib/demos/revenue/script";
import { forPersona } from "@/lib/demos/revenue/questions";
import { areas, keyQuestions, modelFindings, modelMap, type Area } from "@/lib/demos/revenue/steps";
import { trapMeta } from "@/lib/demos/revenue/traps";
import { FAMILIES } from "@/lib/model/types";
import { color } from "@/lib/theme";
import { tintAt } from "@/lib/tints";
import { Head, Ring, ViewTabs } from "./AppParts";
import { Cites } from "./parts";

const VIEWS: [RSceneId, string][] = [["m-areas", "Overview"], ["m-deck", "Review deck"], ["m-map", "Model map"], ["m-review", "Review & approve"]];
/** The card tints as hex, in lib/tints order, for the SVG map. */
const TINT = [color.tint.indigo, color.tint.cyan, color.tint.violet, color.tint.teal, color.tint.amber, color.tint.rose];

export function ModelScreen({ scene, kb, persona, onWhy, onScene }: { scene: RSceneId; kb: RevenueKB; persona: Role; onWhy: () => void; onScene: (s: RSceneId) => void }) {
  const at = useSceneTime(STEP_SCENES[2], scene);
  const findings = useMemo(() => modelFindings(kb, SOURCES), [kb]);
  const cards = useMemo(() => areas(kb, findings), [kb, findings]);
  const map = useMemo(() => modelMap(kb), [kb]);
  const qs = useMemo(() => keyQuestions(persona, findings, SOURCES), [persona, findings]);
  const kept = at("m-review") >= ACT;
  return (
    <div className="flex flex-col gap-3">
      <Head n={2} sub="Everything the assistant knows has a place: six areas, each item with an owner." todo="Review the defaults, then approve the model." onWhy={onWhy} />
      <ViewTabs label="Context database views" views={VIEWS} current={scene} onScene={onScene} />
      {scene === "m-areas" && <Overview now={at("m-areas")} cards={cards} findings={findings} qs={qs} links={map.relationships} onScene={onScene} />}
      {scene === "m-deck" && <Deck now={at("m-deck")} kb={kb} persona={persona} total={cards.find((c) => c.area === "rule")!.count} />}
      {scene === "m-map" && <MapView now={at("m-map")} cards={cards} map={map} />}
      {scene === "m-review" && <Review now={at("m-review")} kb={kb} findings={findings} qs={qs} kept={kept} />}
    </div>
  );
}

type Findings = ReturnType<typeof modelFindings>;
type Qs = ReturnType<typeof keyQuestions>;

// ------------------------------------------------------------------ overview: the six areas
function Overview({ now, cards, findings, qs, links, onScene }: { now: number; cards: ReturnType<typeof areas>; findings: Findings; qs: Qs; links: number; onScene: (s: RSceneId) => void }) {
  const blocking = findings.filter((f) => f.level === "blocking"), warnings = findings.length - blocking.length;
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-paper-line bg-white px-3 py-2 text-xs shadow-card sm:text-sm">
        <b className="text-ink">{qs.filter((q) => !q.blockedBy).length} of {qs.length} key questions covered</b>
        <span className="text-ink"><b className="text-bad">{blocking.length}</b> blocking · <b>{warnings}</b> warnings</span>
        {blocking[0] && <span className="flex min-w-0 items-center gap-1.5"><span className="rounded border border-bad/40 bg-bad-soft px-1.5 py-px text-[10px] font-bold text-bad">BLOCKER</span><span className="text-ink">{blocking[0].title}</span>
          <button type="button" onClick={() => onScene("m-review")} className="font-semibold text-brand-deep hover:underline">Fix →</button></span>}
      </div>
      <div className="grid gap-2.5 md:grid-cols-[1.4fr_1fr]">
        <button type="button" onClick={() => onScene("m-deck")} className="flex items-center gap-3 rounded-2xl bg-gradient-to-br from-brand to-tint-violet-solid p-3 text-left text-white shadow-lift lg:p-4">
          <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-white/40 text-lg">🃏</span>
          <span className="min-w-0"><span className="block text-[10px] font-bold uppercase tracking-widest text-white">Review deck</span><span className="block font-serif text-base font-semibold lg:text-lg">Make the playbook yours</span><span className="block text-xs text-white">One card at a time: keep, tweak or set aside. <b>Start →</b></span></span>
        </button>
        <button type="button" onClick={() => onScene("m-map")} className="flex items-center gap-3 rounded-2xl border-2 border-tint-cyan-line bg-tint-cyan-soft p-3 text-left shadow-card lg:p-4">
          <span aria-hidden className="text-2xl">🕸️</span>
          <span className="min-w-0"><span className="block text-[10px] font-bold uppercase tracking-widest text-tint-cyan-ink">Model map</span><span className="block font-serif text-base font-semibold text-ink lg:text-lg">{links.toLocaleString("en-US")} relationships</span><span className="block text-xs text-ink">See how accounts, deals, people and rules connect. <b className="text-tint-cyan-ink">Explore →</b></span></span>
        </button>
      </div>
      <ul data-cue="areas" aria-label="Areas" className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((c, k) => {
          const f = FAMILIES[c.area], t = tintAt(f.tint);
          return (
            <li key={c.area} style={reveal(now, 120 * k)} className={cx("flex min-w-0 flex-col rounded-2xl border-2 p-3 shadow-card", t.card)}>
              <span className="flex items-start gap-2.5">
                <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-xl shadow-sm", t.tile)}><Icon name={f.icon} className="h-5 w-5" /></span>
                <span className="min-w-0"><span className="block font-serif text-base font-semibold leading-snug text-ink">{f.label}</span><span className="block text-xs text-ink">{f.blurb}</span></span>
              </span>
              <span className="mt-2 flex flex-wrap gap-1">{c.examples.map((e) => <span key={e} className="rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-medium text-ink">{e}</span>)}</span>
              <span className="mt-auto flex items-center justify-between gap-2 pt-2 text-xs">
                <span className={cx("flex items-center gap-2 font-semibold", t.ink)}>
                  <Ring value={Math.round((c.count - c.attention) * progress(now, 300 + 120 * k, 700))} total={c.count} label={`${c.count - c.attention} of ${c.count} ready`} />
                  <span>{c.count} items<span className="block font-medium">{c.count - c.attention} ready{c.attention > 0 && <span className="text-bad"> · {c.attention} need{c.attention === 1 ? "s" : ""} attention</span>}</span></span>
                </span>
                <span className={cx("font-medium", t.ink)}>Open →</span>
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

// ------------------------------------------------------------------ review deck: one card at a time
function Deck({ now, kb, persona, total }: { now: number; kb: RevenueKB; persona: Role; total: number }) {
  const [card, next] = [kb.data.playbook.find((r) => r.id === "PB-02")!, kb.data.playbook.find((r) => r.id === "PB-03")!];
  const kept = now >= ACT, gone = progress(now, ACT + 150, 450);
  const t = tintAt(FAMILIES.rule.tint);
  const uses = forPersona(persona).filter((q) => q.traps.some((id) => trapMeta(id).sources.includes("playbook_rules"))).length;
  const show = (r: typeof card, style: CSSProperties) => (
    <div className={cx("rounded-2xl border-2 bg-white p-4 shadow-lift", t.card)} style={style}>
      <p className={cx("flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest", t.ink)}><span className={cx("grid h-8 w-8 place-items-center rounded-lg", t.tile)}><Icon name="shield" className="h-4 w-4" /></span>Sales playbook · used by {uses} of your questions · {r.id}</p>
      <h3 className="mt-1 font-serif text-xl font-semibold text-ink">{r.title}</h3>
      <p className="mt-1 text-sm text-ink">{r.text}</p>
      <p className="mt-2 text-xs text-ink">Owner: {r.owner}</p>
    </div>
  );
  const done = kept ? 1 : 0;
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className={t.ink}><Ring value={done} total={total} size={44} label={`${done} of ${total} confirmed`} /></span>
        <div><h3 className="font-serif text-lg font-semibold text-ink">Review rules & policies</h3><p className="text-xs text-ink"><b>{done}</b> of {total} confirmed · {total - done} left</p></div>
      </div>
      <div className="relative">
        {show(next, { position: "absolute", inset: 0, transform: `translateY(${10 * (1 - gone)}px) scale(${0.97 + 0.03 * gone})`, opacity: 0.6 + 0.4 * gone })}
        {show(card, { position: "relative", transform: `translateX(${gone * 110}%) rotate(${gone * 6}deg)`, opacity: 1 - gone, visibility: gone >= 1 ? "hidden" : undefined })}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <button type="button" className="min-h-[42px] rounded-xl text-sm font-semibold text-ink-soft hover:bg-paper">Not for us <kbd className="ml-1 rounded border border-paper-edge px-1 text-[10px]">N</kbd></button>
        <button type="button" className="min-h-[42px] rounded-xl border border-paper-line bg-white text-sm font-semibold text-ink">Tweak <kbd className="ml-1 rounded border border-paper-edge px-1 text-[10px]">T</kbd></button>
        <button type="button" data-cue="keep" className={cx("min-h-[42px] rounded-xl text-sm font-semibold text-white", kept ? "bg-ok" : "bg-brand")}>✓ Keep <kbd className="ml-1 rounded border border-white/50 px-1 text-[10px]">K</kbd></button>
      </div>
      <p className="text-center text-xs text-ink-soft">{kept ? <span className="font-semibold text-tint-teal-ink">✓ Kept: {card.title}. Next: {next.title}.</span> : "Keep: it's right for you. Not for us: set aside, and you can restore it. Tweak: open and edit."}</p>
    </div>
  );
}

// ------------------------------------------------------------------ model map: how the areas connect
const AT: Record<Area, [number, number]> = { concept: [210, 46], document_class: [340, 112], entity: [340, 236], field: [210, 300], rule: [80, 236], metric: [80, 112] };
const PAIRS: [Area, Area][] = [["concept", "metric"], ["concept", "rule"], ["rule", "metric"], ["entity", "document_class"], ["entity", "field"], ["document_class", "field"], ["document_class", "concept"], ["rule", "field"], ["metric", "field"], ["entity", "rule"]];

function MapView({ now, cards, map }: { now: number; cards: ReturnType<typeof areas>; map: ReturnType<typeof modelMap> }) {
  const items = cards.reduce((n, c) => n + c.count, 0);
  return (
    <section className="rounded-2xl border border-paper-line bg-white p-3 shadow-card lg:p-4">
      <h3 className="font-serif text-lg font-semibold text-ink">Model map</h3>
      <p className="text-xs text-ink-soft lg:text-sm">{items} items and {map.relationships.toLocaleString("en-US")} relationships. Each passage links to the accounts, deals and people in it.</p>
      <div className="mt-2 grid gap-3 md:grid-cols-[1.5fr_1fr]">
        <figure data-cue="map" className="rounded-xl border border-paper-line bg-paper p-1">
          <svg viewBox="0 0 420 346" className="h-auto w-full" role="img" aria-label={`The six areas and how they connect: ${cards.map((c) => `${FAMILIES[c.area].label} ${c.count}`).join(", ")}`}>
            {PAIRS.map(([a, b], k) => {
              const [x1, y1] = AT[a], [x2, y2] = AT[b], len = Math.hypot(x2 - x1, y2 - y1), p = progress(now, 300 + 90 * k, 600);
              return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} stroke={color.paper.edge} strokeWidth={3} strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - p)} />;
            })}
            {cards.map((c, k) => {
              const [x, y] = AT[c.area], t = TINT[FAMILIES[c.area].tint % TINT.length], p = progress(now, 100 + 110 * k, 400);
              return (
                <g key={c.area} style={{ opacity: 0.25 + 0.75 * p }}>
                  <circle cx={x} cy={y} r={24 + 4 * p} fill={t.soft} stroke={t.solid} strokeWidth={2.5} />
                  <text x={x} y={y + 5} textAnchor="middle" fontSize={15} fontWeight={700} fill={t.ink}>{c.count}</text>
                  <text x={x} y={y + 44} textAnchor="middle" fontSize={11} fill={color.ink.DEFAULT}>{FAMILIES[c.area].label}</text>
                </g>
              );
            })}
          </svg>
        </figure>
        <div className="rounded-xl border border-paper-line p-3">
          <h4 className="text-sm font-semibold text-ink">Most connected</h4>
          <ol className="mt-1 space-y-1">
            {map.top.map((x, k) => <li key={x.id} style={reveal(now, 500 + 100 * k)} className="flex justify-between gap-2 text-sm text-ink"><span className="min-w-0 truncate">{x.label}</span><span className="shrink-0 text-xs text-ink-soft">{x.links} links</span></li>)}
          </ol>
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ review and approve
function Review({ now, kb, findings, qs, kept }: { now: number; kb: RevenueKB; findings: Findings; qs: Qs; kept: boolean }) {
  const blocking = findings.filter((f) => f.level === "blocking"), warnings = findings.filter((f) => f.level === "warning");
  const owner = kb.data.owners.find((o) => blocking[0]?.term && o.topic.toLowerCase().startsWith(blocking[0].term.toLowerCase()));
  const approved = now >= ACT + 900;
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-serif text-lg font-semibold text-ink">Review and approve the model</h3>
          <p className="text-xs text-ink-soft lg:text-sm">Findings, not a score: what&apos;s wrong, why it matters, how to fix it. Blockers stop approval.</p>
        </div>
        <button type="button" data-cue="approve-model" className={cx("min-h-[38px] rounded-xl px-4 text-sm font-semibold", approved ? "bg-ok-soft text-tint-teal-ink" : kept ? "bg-brand text-white" : "border border-paper-line bg-paper text-ink-soft")}>{approved ? "✓ Approved as version 1" : "Approve the model"}</button>
      </div>
      <div className="rounded-2xl border border-paper-line bg-white p-3 shadow-card">
        <h4 className="text-sm font-semibold text-ink">Your questions</h4>
        <ul className="mt-1 space-y-1.5">
          {qs.map(({ q, uses, blockedBy }) => {
            const ok = !blockedBy || kept;
            return (
              <li key={q.id} className="flex gap-2 text-sm">
                <span aria-hidden className={cx("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white", ok ? "bg-ok" : "bg-warn")}>{ok ? "✓" : "!"}</span>
                <span className="min-w-0"><span className="text-ink">{q.text}</span><span className="sr-only">{ok ? ": covered." : ": blocked."}</span><span className="block text-[11px] text-ink-soft">Uses {uses.join(", ")}{blockedBy && !kept ? ` · blocked by ${blockedBy}` : ""}</span></span>
              </li>
            );
          })}
        </ul>
      </div>
      <h4 className="text-xs font-bold uppercase tracking-wider text-ink-soft">Blocking ({kept ? 0 : blocking.length})</h4>
      {blocking.map((f) => (
        <div key={f.title} className={cx("rounded-2xl border px-3 py-2 text-sm", kept ? "border-ok/40 bg-ok-soft" : "border-bad/30 bg-bad-soft")}>
          <p className="font-semibold text-ink">{f.title}</p>
          <p className="text-xs text-ink">{f.why}</p>
          {kept
            ? <p className="mt-1 text-xs font-semibold text-tint-teal-ink">✓ Both meanings kept. Answers show both until {owner?.owner ?? "the owner"} approves one.</p>
            : <p className="mt-1 text-xs text-ink">Fix: {f.fix}</p>}
          {!kept && (
            <span className="mt-1.5 flex flex-wrap gap-1.5">
              <button type="button" data-cue="keep-both" className="min-h-[32px] rounded-lg bg-brand px-3 text-xs font-semibold text-white">Keep each team&apos;s meaning</button>
              <button type="button" className="min-h-[32px] rounded-lg border border-paper-line bg-white px-3 text-xs font-semibold text-ink">Choose a meaning</button>
            </span>
          )}
          <Cites cites={[f.cite]} label="Evidence" />
        </div>
      ))}
      <h4 className="text-xs font-bold uppercase tracking-wider text-ink-soft">Warnings ({warnings.length})</h4>
      {warnings.map((f) => (
        <div key={f.title} className="rounded-2xl border border-tint-amber-line bg-tint-amber-soft px-3 py-2 text-sm">
          <p className="font-semibold text-ink">{f.title}</p>
          <p className="text-xs text-ink">{f.why}</p>
          <p className="text-xs text-tint-amber-ink">Fix: {f.fix}</p>
        </div>
      ))}
    </section>
  );
}
