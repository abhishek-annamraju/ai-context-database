"use client";
/** Step 4: simulated code set, payer and policy updates: old vs new, impact, versions by date of service, stale flags, sign-off. */
import { useState } from "react";
import { cx, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import type { Model } from "@/lib/demos/arintra/model";
import { STEP_SCENES, type ASceneId } from "@/lib/demos/arintra/script";
import { day, iso } from "@/lib/demos/arintra/types";
import { ruleFor } from "@/lib/demos/arintra/versions";
import { Chip, Head } from "./Parts";

const BY_SCENE: Partial<Record<ASceneId, "A" | "B" | "C">> = { "u-a": "A", "u-b": "B", "u-c": "C", "u-history": "B" };

export function UpdatesStep({ scene, m, onPause }: { scene: ASceneId; m: Model; onPause: () => void }) {
  const at = useSceneTime(STEP_SCENES[4], scene);
  const [pick, setPick] = useState<"A" | "B" | "C" | null>(null);
  const [signed, setSigned] = useState<Record<string, boolean>>({});
  const id = pick ?? BY_SCENE[scene] ?? "A";
  const u = m.updates.find((x) => x.id === id)!, im = m.impacts.find((x) => x.id === id)!;
  const sceneOf = { A: "u-a", B: "u-b", C: "u-c" } as const;
  const now = at(sceneOf[id]);
  const isSigned = signed[id] || now >= ACT + 1800;
  const title = (k: string) => m.cards.find((c) => c.key === k)?.title ?? k;
  const hist = m.cards.find((c) => c.key === (id === "B" ? "summit-25" : id === "C" ? "meera-hf-query" : "meera-hf-query"))!;
  const q = (cid: string) => m.queue.find((x) => x.id === cid)!;
  const h = at("u-history");
  return (
    <div className="flex flex-col gap-3">
      <Head n={4} sub="Code sets, payer rules and hospital policy change. Each change adds a new version with an effective date; charts are coded by date of service." />
      <div role="tablist" aria-label="Updates" className="flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-paper-line bg-white p-1 shadow-card">
        {m.updates.map((x) => (
          <button key={x.id} type="button" role="tab" aria-selected={id === x.id} data-cue={`update-${x.id}`} onClick={() => { onPause(); setPick(x.id); }}
            className={cx("min-h-[36px] shrink-0 rounded-xl px-3 text-left text-xs font-semibold sm:text-sm", id === x.id ? "bg-brand text-white" : "text-ink hover:bg-brand-soft")}>Update {x.id}: {x.title.split(":")[0]}</button>
        ))}
      </div>
      <section className="rounded-2xl border border-paper-line bg-white p-3 shadow-card lg:p-4">
        <p className="flex flex-wrap items-center gap-1.5"><Chip tone="amber">Simulated update for demo</Chip><span className="text-xs text-ink-soft">{u.from} · effective {day(u.effective)}</span></p>
        <h3 className="mt-1 font-serif text-base font-semibold text-ink lg:text-lg">{u.title}</h3>
        <ul className="mt-2 space-y-2" aria-label="What changed">
          {u.changes.map((c) => (
            <li key={c.code} className="text-xs">
              <p className="font-semibold text-ink">{c.label}: <code className="font-mono">{c.code}</code></p>
              <div className="mt-1 grid gap-1.5 sm:grid-cols-2">
                <p className="rounded-lg border border-paper-line bg-paper px-2 py-1.5 text-ink"><b className="text-ink-soft">Old</b><br />{c.old}</p>
                <p className="rounded-lg border border-brand/30 bg-brand-soft px-2 py-1.5 text-ink"><b className="text-brand-deep">New from {day(u.effective)}</b><br />{c.new}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-3 grid gap-2 lg:grid-cols-3">
          <div className="rounded-xl border border-paper-line p-2.5 text-xs">
            <p className="font-bold uppercase tracking-wider text-ink-soft">Impact</p>
            <ul className="mt-1 space-y-1">{im.cards.map((k) => <li key={k} className="rounded-lg bg-tint-amber-soft px-2 py-1 font-semibold text-tint-amber-ink">✎ {title(k)}</li>)}</ul>
            <p className="mt-1.5 text-ink"><b>{im.past}</b> past charts and claims, dated before {day(u.effective)}, stay on the old version.</p>
            <p className="mt-1 text-ink">Today&apos;s queue: {im.oldVersion.length ? `${im.oldVersion.map((x) => q(x).label).join(", ")} (old version)` : "none on the old version"}{im.newVersion.length ? `; ${im.newVersion.map((x) => q(x).label).join(", ")} (new version)` : ""}.</p>
          </div>
          <div className="rounded-xl border border-paper-line p-2.5 text-xs">
            <p className="font-bold uppercase tracking-wider text-ink-soft">Stale rule flags</p>
            {im.stale.length ? <ul className="mt-1 space-y-1">{im.stale.map((s) => <li key={s.card} className="text-ink"><Chip tone="rose">Needs review</Chip> <b>{title(s.card)}</b>: {s.why}</li>)}</ul> : <p className="mt-1 text-ink">No other rules need review.</p>}
          </div>
          <div className="rounded-xl border border-paper-line p-2.5 text-xs">
            <p className="font-bold uppercase tracking-wider text-ink-soft">Sign-off</p>
            <p className="mt-1 text-ink">The new version publishes only after a human signs off. The old version is kept.</p>
            <button type="button" onClick={() => { onPause(); setSigned((s) => ({ ...s, [id]: true })); }} disabled={isSigned}
              className={cx("mt-1.5 min-h-[32px] rounded-lg px-3 font-semibold", isSigned ? "bg-ok-soft text-tint-teal-ink" : "bg-brand text-white")}>{isSigned ? `✓ Published by ${id === "B" ? "revenue integrity lead" : "coding lead"}` : "Sign off and publish"}</button>
          </div>
        </div>
      </section>
      <section data-cue="history" className="rounded-2xl border border-paper-line bg-white p-3 shadow-card" style={reveal(h === -Infinity && !pick ? -Infinity : Infinity, 0)}>
        <h3 className="text-xs font-bold uppercase tracking-wider text-ink-soft">Version history: {hist.title}</h3>
        <ol className="mt-2 flex flex-col gap-1.5 sm:flex-row" aria-label="Versions">
          {hist.versions.map((v) => (
            <li key={v.v} className="min-w-0 flex-1 rounded-xl border border-paper-line bg-paper px-2.5 py-1.5 text-[11px] text-ink">
              <p className="flex items-center justify-between gap-2"><b className="text-xs">{v.v}</b><span className="text-ink-soft">from {day(v.effective)}</span></p>
              <p className="mt-0.5">{v.text}</p>
              <p className="mt-0.5 text-ink-soft">{v.why}</p>
            </li>
          ))}
        </ol>
        <ul className="mt-2 flex flex-wrap gap-1.5 text-xs" aria-label="Which version a chart gets">
          {m.queue.filter((x) => (hist.key === "summit-25" ? x.codes.some((c) => c.includes("-25")) : x.codes.some((c) => /I50|HF/.test(c)))).map((x) => (
            <li key={x.id} className="rounded-full border border-paper-line bg-white px-2.5 py-1 text-ink">{x.label}, seen {day(x.dos)} → <b>{ruleFor(hist, iso(x.dos))?.v}</b></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
