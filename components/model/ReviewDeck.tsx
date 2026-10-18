"use client";
/**
 * The review deck: turn industry defaults into your own model, one card at a time.
 * Keep it, tweak it, or set it aside; every choice is saved and can be undone. Progress is
 * a real count of items a person has confirmed, never an estimate.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, ErrorNote, cx } from "@/components/ui";
import { api } from "@/lib/client/api";
import { CARDS, familyOf, type ContextItem } from "@/lib/model/types";
import { tintAt } from "@/lib/tints";
import { Chips } from "./profiles";
import { FamilyIcon, isConfirmed, primaryText, useModel } from "./shared";

type Choice = "keep" | "drop";
const CRIT = ["critical", "high", "medium", "low"];
const MILESTONES = [10, 25, 50, 100, 200];

export function Ring({ value, total, size = 56, label }: { value: number; total: number; size?: number; label?: string }) {
  const r = size / 2 - 5, c = 2 * Math.PI * r, f = total ? value / total : 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label ?? `${value} of ${total} confirmed`} className="shrink-0 -rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.15} strokeWidth={5} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={5} strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} className="motion-safe:transition-[stroke-dasharray] motion-safe:duration-500" />
    </svg>
  );
}

function Facts({ it }: { it: ContextItem }) {
  const s = it.spec ?? {};
  switch (it.family) {
    case "concept": return <Chips items={[...(it.meaning?.abbreviations ?? []), ...(it.meaning?.synonyms ?? [])].slice(0, 6)} />;
    case "document_class": return <ol className="flex flex-wrap gap-1.5">{((s.sections as { name: string }[] | undefined) ?? []).slice(0, 8).map((x, i) => <li key={x.name} className="rounded-lg bg-white/80 px-2 py-1 text-sm text-ink">{i + 1}. {x.name}</li>)}</ol>;
    case "entity": return <p className="font-mono text-2xl font-bold text-ink">{String(s.example ?? "")} <span className="text-sm font-normal text-ink-soft">{String(s.id_pattern ?? "")}</span></p>;
    case "field": return <p className="flex flex-wrap gap-2 text-sm"><span className="rounded-lg bg-white/80 px-2 py-1 font-mono text-ink">{String(s.type ?? "")}</span>{!!s.unit && <span className="rounded-lg bg-white/80 px-2 py-1 font-mono text-ink">{String(s.unit)}</span>}{s.example !== undefined && <span className="rounded-lg bg-white/80 px-2 py-1 font-mono text-ink">e.g. {String(s.example)}</span>}</p>;
    case "metric": return primaryText(it).includes(String(s.formula ?? "∅")) ? null : <p className="font-mono text-lg font-semibold text-ink">= {String(s.formula ?? "")}{s.grain ? <span className="ml-2 font-sans text-sm font-normal text-ink-soft">per {String(s.grain)}</span> : null}</p>;
    case "rule": return it.subtype ? <span className="rounded-lg bg-white/80 px-2 py-1 text-sm text-ink">{it.subtype.replace(/_/g, " ")}</span> : null;
    default: return null;
  }
}

export function ReviewDeck({ family }: { family: string | null }) {
  const { view, go, reload } = useModel();
  const [decided, setDecided] = useState<Map<string, Choice>>(new Map());
  const [history, setHistory] = useState<string[]>([]);
  const [leaving, setLeaving] = useState<Choice | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [milestone, setMilestone] = useState<string | null>(null);
  const touched = useRef(false);
  // Sync the full model once when leaving the deck, not after every card.
  useEffect(() => () => { if (touched.current) void reload(); }, [reload]);

  const fam = family && CARDS.includes(family as (typeof CARDS)[number]) ? family : null;
  const all = useMemo(() => (fam ? view.model.items.filter((i) => i.family === fam && i.status !== "superseded") : []), [view, fam]);
  const queue = useMemo(() => all.filter((i) => !isConfirmed(i) && i.status !== "deprecated").sort((a, b) => Number(b.required) - Number(a.required) || CRIT.indexOf(a.criticality) - CRIT.indexOf(b.criticality) || a.name.localeCompare(b.name)), [all]);
  const left = queue.filter((i) => !decided.has(i.id));
  const cur = left[0];
  const confirmed = all.filter(isConfirmed).length + [...decided.values()].filter((c) => c === "keep").length;
  const reviewed = decided.size;

  const choose = useCallback(async (choice: Choice) => {
    if (!cur || leaving) return;
    setLeaving(choice);
    setError(null);
    touched.current = true;
    const id = cur.id;
    api("/api/model", { method: "POST", json: { op: "review", decisions: [{ id, choice }] } }).catch((e) => {
      setError(e);
      setDecided((m) => { const n = new Map(m); n.delete(id); return n; });
    });
    window.setTimeout(() => {
      setDecided((m) => new Map(m).set(id, choice));
      setHistory((h) => [...h, id]);
      setLeaving(null);
      const n = reviewed + 1;
      if (left.length === 1) setMilestone(`Every ${familyOf(fam!).label.toLowerCase()} item is reviewed.`);
      else if (MILESTONES.includes(n)) setMilestone(`${n} reviewed this session.`);
    }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 220);
  }, [cur, leaving, reviewed, left.length, fam]);

  const undo = useCallback(async () => {
    const id = history[history.length - 1];
    if (!id) return;
    setHistory((h) => h.slice(0, -1));
    setDecided((m) => { const n = new Map(m); n.delete(id); return n; });
    try { await api("/api/model", { method: "POST", json: { op: "review", decisions: [{ id, choice: "undo" }] } }); } catch (e) { setError(e); }
  }, [history]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select") || e.metaKey || e.ctrlKey) return;
      const k = e.key.toLowerCase();
      if (k === "k") void choose("keep");
      else if (k === "n") void choose("drop");
      else if (k === "t" && cur) go({ item: cur.id });
      else if (k === "u") void undo();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [choose, undo, cur, go]);
  useEffect(() => { if (milestone) { const t = window.setTimeout(() => setMilestone(null), 3200); return () => window.clearTimeout(t); } }, [milestone]);

  if (!fam) return <DeckPicker />;
  const t = tintAt(familyOf(fam).tint);
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center gap-4">
        <span className={t.ink}><Ring value={confirmed} total={all.length} size={64} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-2xl font-semibold text-ink">Review {familyOf(fam).label.toLowerCase()}</h2>
          <p className="text-sm text-ink" aria-live="polite"><strong>{confirmed}</strong> of {all.length} confirmed · {left.length} industry defaults left{reviewed ? ` · ${reviewed} reviewed this session` : ""}</p>
        </div>
        <Button variant="ghost" onClick={() => go({ view: "deck", family: null })}>Switch card</Button>
      </div>
      {milestone && <p role="status" className="animate-milestone rounded-2xl border-2 border-tint-teal-line bg-ok-soft px-4 py-3 text-center font-semibold text-tint-teal-ink">🎉 {milestone}</p>}
      <ErrorNote error={error} />

      {cur ? (
        <>
          <div className="relative">
            {left[1] && <div aria-hidden className={cx("absolute inset-x-6 -bottom-3 h-full rounded-3xl border-2 opacity-60", t.card)} />}
            <article key={cur.id} aria-live="polite" aria-label={`${cur.name}, ${left.length} left`} className={cx("relative rounded-3xl border-2 p-6 shadow-lift sm:p-8", t.card, leaving === "keep" ? "animate-deck-keep" : leaving === "drop" ? "animate-deck-drop" : "animate-stage-in")}>
              <div className="flex items-start gap-3">
                <FamilyIcon family={cur.family} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className={cx("text-xs font-semibold uppercase tracking-widest", t.ink)}>Industry default{cur.required ? " · needed by your questions" : ""} · {cur.criticality}</div>
                  <h3 className="mt-1 font-serif text-2xl font-semibold leading-tight text-ink">{cur.name}</h3>
                </div>
              </div>
              <p className="mt-4 text-base leading-relaxed text-ink">{primaryText(cur)}</p>
              <div className="mt-4"><Facts it={cur} /></div>
              {cur.owner && <p className="mt-4 text-sm text-ink-soft">Owner: {cur.owner}</p>}
            </article>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <Button variant="ghost" className="min-h-[52px] border border-paper-edge" disabled={!!leaving} onClick={() => choose("drop")}>Not for us <kbd className="ml-1 hidden rounded border border-paper-edge px-1 text-xs sm:inline">N</kbd></Button>
            <Button variant="secondary" className="min-h-[52px]" onClick={() => go({ item: cur.id })}>Tweak <kbd className="ml-1 hidden rounded border border-paper-edge px-1 text-xs sm:inline">T</kbd></Button>
            <Button variant="primary" className="min-h-[52px] text-base" disabled={!!leaving} onClick={() => choose("keep")}>✓ Keep <kbd className="ml-1 hidden rounded border border-white/40 px-1 text-xs sm:inline">K</kbd></Button>
          </div>
          <p className="text-center text-sm text-ink-soft">
            {history.length > 0 && <button onClick={undo} className="font-medium text-brand-deep hover:underline">↶ Undo last ({history.length})</button>}
            {history.length > 0 && " · "}Keep = it&apos;s right for you. Not for us = set aside (restorable). Tweak = open and edit.
          </p>
        </>
      ) : (
        <div className="animate-milestone rounded-3xl border-2 border-tint-teal-line bg-ok-soft p-8 text-center">
          <div className="text-4xl" aria-hidden>🏁</div>
          <h3 className="mt-2 font-serif text-2xl font-semibold text-ink">Nothing left to review here</h3>
          <p className="mt-1 text-ink">{confirmed} of {all.length} {familyOf(fam).label.toLowerCase()} are confirmed. Documents you add later will suggest changes for you to approve.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button variant="primary" onClick={() => go({ view: "deck", family: null })}>Review another card</Button>
            <Button variant="secondary" onClick={() => go({ view: "overview", family: null })}>Back to the model</Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Choose which card to review: each shows its real confirmed count. */
function DeckPicker() {
  const { view, go } = useModel();
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-serif text-2xl font-semibold text-ink">Review deck</h2>
        <p className="text-sm text-ink-soft">The model starts from industry defaults. Go through them one card at a time: keep what fits, tweak what doesn&apos;t, set aside what you never use.</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CARDS.map((f) => {
          const items = view.model.items.filter((i) => i.family === f && i.status !== "superseded");
          const done = items.filter(isConfirmed).length;
          const t = tintAt(familyOf(f).tint);
          return (
            <li key={f}>
              <button onClick={() => go({ view: "deck", family: f })} className={cx("flex w-full items-center gap-3 rounded-2xl border-2 p-4 text-left shadow-card transition-transform motion-safe:duration-150 hover:-translate-y-0.5", t.card)}>
                <span className={t.ink}><Ring value={done} total={items.length} /></span>
                <span className="min-w-0"><span className="block font-semibold text-ink">{familyOf(f).label}</span><span className={cx("block text-sm", t.ink)}>{done} of {items.length} confirmed</span></span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
