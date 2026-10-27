"use client";
/**
 * Step 3 · Connect sources, shaped like the app's Step 3: one card per system and how it is
 * connected, grouped as on that page, what no source supplies, and a system opened to see what is
 * inside. Emails, calls and Slack show as the assistant reads them: personal details already gone.
 */
import { useMemo, useState, type ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { cx, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import { SOURCES } from "@/lib/demos/revenue/data";
import { pid, type Passage, type RevenueKB } from "@/lib/demos/revenue/kb";
import { day } from "@/lib/demos/revenue/rules";
import { STEP_SCENES, type DemoFacts, type RSceneId } from "@/lib/demos/revenue/script";
import { FRESH_DAYS, SYSTEM_GROUPS, entries, sourceGaps, systems } from "@/lib/demos/revenue/steps";
import { tintAt } from "@/lib/tints";
import { Head, Status } from "./AppParts";

const TAG: Record<string, string> = { API: "bg-tint-cyan-ink text-white", JDBC: "bg-tint-teal-ink text-white", OAuth: "bg-tint-violet-ink text-white", Webhook: "bg-tint-rose-ink text-white" };
const BADGE: Record<string, [string, string]> = {
  call_transcripts: ["CALL", "bg-tint-violet-ink"], email_threads: ["MAIL", "bg-tint-indigo-ink"], slack_messages: ["CHAT", "bg-tint-cyan-ink"], contracts: ["PDF", "bg-tint-rose-ink"],
  playbook_rules: ["PAGE", "bg-tint-amber-ink"], glossary: ["PAGE", "bg-tint-amber-ink"],
};
/** What the PII scrubber leaves in place of a removed detail. */
const MARKS = /(\[(?:email|phone|person|card|ip)\])/;
const MARK = /\[(?:email|phone|person|card|ip)\]/;
/** The passage Step 3 points at: the Orbitline buyer on when procurement can sign. */
const KEY_PASSAGE = pid("call_transcripts", "CALL-01@00:04:45");

export function SourcesScreen({ scene, kb, facts, onWhy, onPause }: { scene: RSceneId; kb: RevenueKB; facts: DemoFacts; onWhy: () => void; onPause: () => void }) {
  const at = useSceneTime(STEP_SCENES[3], scene);
  const a = at("s-systems"), b = at("s-open"), c = at("s-pii"), d = at("s-age");
  const all = useMemo(() => systems(kb, SOURCES), [kb]);
  const gaps = useMemo(() => sourceGaps(kb), [kb]);
  const [pick, setPick] = useState<string | null>(null);
  const open = all.find((s) => s.id === (pick ?? (b >= ACT ? "call-recorder" : null))) ?? null;
  const fresh = SOURCES.length - all.reduce((n, s) => n + s.stale.length, 0);
  const scrubbed = c >= ACT;
  return (
    <div className="flex flex-col gap-3">
      <Head n={3} sub="Each card is one system and how it is connected. Open one to see what's inside." todo="Open a few systems and look at what's inside." onWhy={onWhy} />
      <section className="rounded-2xl border border-paper-line bg-white px-3 py-2.5 shadow-card">
        <h3 className="font-serif text-base font-semibold text-ink">How your sources fill the context database <span className="font-sans text-xs font-normal text-ink-soft">· {SOURCES.length} sources, {facts.passages} passages, {fresh} changed in the last {FRESH_DAYS} days</span></h3>
        <p className="mt-1 text-xs text-ink">Nothing here supplies:</p>
        <ul className="mt-0.5 space-y-0.5 text-xs text-ink">{gaps.map((g) => <li key={g.missing}>• {g.missing} <span className="text-ink-soft">Owner: {g.owner}.</span></li>)}</ul>
        <p className="mt-1 text-xs text-ink-soft">Answers say &ldquo;I don&apos;t know&rdquo; for these, and name the owner.</p>
      </section>
      <div data-cue="systems" className="flex flex-col gap-3">
        {SYSTEM_GROUPS.map((title, g) => (
          <section key={title}>
            <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-soft">{title}</h3>
            <ul aria-label={title} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {all.filter((s) => s.meta.group === g).map((s, k) => {
                const t = tintAt(s.meta.tint), on = open?.id === s.id, flag = s.stale.length > 0 && d >= ACT;
                return (
                  <li key={s.id} style={reveal(a, 90 * (k + 5 * g))}>
                    <button type="button" data-cue={`sys-${s.id}`} aria-expanded={on} onClick={() => { onPause(); setPick(s.id); }}
                      className={cx("flex h-full w-full flex-col rounded-2xl border-2 p-2.5 text-left shadow-card transition-colors", t.card, on ? cx(t.selected, "ring-4", t.ring) : flag ? "border-warn ring-2 ring-warn/30" : "hover:border-ink/25")}>
                      <span className="flex items-start gap-2.5">
                        <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-xl shadow-sm", t.tile)}><Icon name={s.meta.icon} className="h-5 w-5" /></span>
                        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold leading-snug text-ink">{s.name}</span><span className={cx("block text-xs font-medium", t.ink)}>{s.rows.map((r) => r.title).join(" · ")}</span></span>
                      </span>
                      <span className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className={cx("rounded-md px-1.5 py-0.5 text-[11px] font-semibold", TAG[s.meta.tag])}>{s.meta.tag}</span>
                        <span className="text-xs text-ink">{s.meta.connector}</span>
                      </span>
                      <span className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-2 text-xs">
                        <span className="text-ink">{s.passages} passages · {s.days === 0 ? "updated today" : `updated ${s.days}d ago`}</span>
                        <Status live={s.meta.live} />
                      </span>
                      {(flag || (scrubbed && s.pii > 0)) && (
                        <span className="mt-1.5 flex flex-wrap gap-1 text-[11px] font-semibold">
                          {scrubbed && s.pii > 0 && <span className="rounded-full bg-white px-1.5 py-0.5 text-tint-violet-ink">PII removed: {s.pii}</span>}
                          {flag && <span className="rounded-full bg-warn px-1.5 py-0.5 text-white">Stale: flagged</span>}
                          {flag && <span className="rounded-full bg-white px-1.5 py-0.5 text-warn">{s.stale.map((r) => `${r.title}, ${r.days} days old`).join(" · ")}</span>}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {open && <SystemPanel key={open.id} kb={kb} system={open} now={b} scrubbed={scrubbed || pick !== null} />}
    </div>
  );
}

type System = ReturnType<typeof systems>[number];

/** One system, opened: its records on the left, the one picked on the right, as the assistant reads it. */
function SystemPanel({ kb, system, now, scrubbed }: { kb: RevenueKB; system: System; now: number; scrubbed: boolean }) {
  const t = tintAt(system.meta.tint);
  const list = useMemo(() => system.rows.flatMap((r) => entries(kb, r.id).map((e) => ({ ...e, source: r.id }))), [kb, system]);
  const [sel, setSel] = useState(0);
  const e = list[sel] ?? list[0];
  // The walkthrough points at the first detail the scrubber took out.
  const firstMark = e.passages.find((p) => MARK.test(p.text))?.id;
  return (
    <section aria-labelledby="system-title" className="overflow-hidden rounded-2xl border border-paper-line bg-white shadow-lift animate-demo-fade">
      <header className={cx("flex flex-wrap items-center gap-2.5 border-b px-3 py-2.5", t.card)}>
        <span className={cx("grid h-10 w-10 place-items-center rounded-xl", t.tile)}><Icon name={system.meta.icon} className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <h3 id="system-title" className="font-serif text-base font-semibold text-ink lg:text-lg">{system.name}</h3>
          <p className="text-xs text-ink">{system.meta.kind} · connected with {system.meta.connector.toLowerCase()} · {system.meta.sync} · owned by {[...new Set(system.rows.map((r) => r.owner))].join(", ")}</p>
        </div>
        {system.pii > 0 && <span data-testid="system-pii" className={cx("rounded-full bg-tint-violet-soft px-2.5 py-1 text-xs font-semibold text-tint-violet-ink", scrubbed && "ring-2 ring-tint-violet-solid")}>PII removed: {system.pii}</span>}
        <Status live={system.meta.live} />
      </header>
      <div className="grid lg:grid-cols-[minmax(220px,300px)_1fr]">
        <div className="border-b border-paper-line p-2 lg:border-b-0 lg:border-r">
          <p className="mb-1 px-1 text-xs font-medium text-ink-soft">{list.length} items</p>
          <ul aria-label={`Contents of ${system.name}`} className="max-h-[220px] space-y-0.5 overflow-y-auto pr-1 lg:max-h-[340px]">
            {list.map((x, k) => {
              const [tag, cls] = BADGE[x.source] ?? ["ROW", "bg-ink-soft"];
              return (
                <li key={`${x.source}-${x.title}`} style={reveal(now, ACT + 60 * Math.min(k, 8))}>
                  <button type="button" onClick={() => setSel(k)} aria-current={k === sel ? "true" : undefined} className={cx("flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left", k === sel ? "bg-brand-soft ring-1 ring-brand" : "hover:bg-paper")}>
                    <span aria-hidden className={cx("mt-0.5 w-10 shrink-0 rounded px-1 py-0.5 text-center text-[9px] font-bold text-white", cls)}>{tag}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-ink">{x.title}</span><span className={cx("block text-[11px]", k === sel ? "text-ink" : "text-ink-soft")}>{x.ref} · {x.passages.length} passage{x.passages.length === 1 ? "" : "s"} · {day(x.date)}</span></span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="min-w-0 p-3" style={reveal(now, ACT + 300)}>
          <p className="text-sm font-semibold text-ink">{e.title}</p>
          <p className="font-mono text-[11px] text-ink-soft">{e.source}://{e.ref}</p>
          <ul tabIndex={0} aria-label={`Text of ${e.title}, as the assistant reads it`} className="mt-2 max-h-[260px] space-y-1 overflow-y-auto rounded-xl border border-paper-line p-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand text-[13px] leading-relaxed text-ink lg:max-h-[360px]">
            {e.passages.map((p) => <Line key={p.id} p={p} scrubbed={scrubbed} cue={p.id === firstMark ? "pii" : undefined} />)}
          </ul>
        </div>
      </div>
    </section>
  );
}

/** One passage: the key one marked, and each removed detail shown as removed. */
function Line({ p, scrubbed, cue }: { p: Passage; scrubbed: boolean; cue?: string }) {
  const bits = p.text.split(MARKS), at = bits.findIndex((x) => MARK.test(x));
  const parts: ReactNode[] = bits.map((x, k) => MARK.test(x)
    ? <mark key={k} data-cue={k === at ? cue : undefined} className={cx("rounded px-1 font-mono text-[11px] transition-colors", scrubbed ? "bg-tint-violet-soft text-tint-violet-ink ring-1 ring-tint-violet-line" : "bg-transparent text-ink")}>{x}<span className="sr-only"> (removed before reading)</span></mark>
    : x);
  const key = p.id === KEY_PASSAGE;
  return (
    <li data-cue={key ? "passage" : undefined} className={cx("rounded-md px-1.5 py-0.5", key && "bg-tint-amber-soft ring-1 ring-tint-amber-line")}>
      {p.ref.includes("@") && <span className={cx("mr-1.5 font-mono text-[11px]", key ? "text-ink" : "text-ink-soft")}>{p.ref.split("@")[1]}</span>}{parts}
    </li>
  );
}
