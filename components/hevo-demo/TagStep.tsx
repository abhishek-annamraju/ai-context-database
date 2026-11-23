"use client";
/** Step 4: a discovery question becomes tags; three records tagged for the roles that need them; one human correction. */
import { useState } from "react";
import { cx, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import type { Model } from "@/lib/demos/hevo/model";
import { STEP_SCENES, type HSceneId } from "@/lib/demos/hevo/script";
import { num, when } from "@/lib/demos/hevo/types";
import { Chip, FILL, Head, HevoAdds, Panel, SCREEN, T } from "./Parts";

const pct = (c: number) => Math.round(c * 100);

export function TagStep({ scene, m, onPause }: { scene: HSceneId; m: Model; onPause: () => void }) {
  const at = useSceneTime(STEP_SCENES[4], scene);
  const a = at("t-question"), b = at("t-examples"), c = at("t-correct");
  const [mine, setMine] = useState(false);
  const fixed = mine || c >= ACT + 600;
  const tg = m.tagging, roles = new Map(tg.vocab.map((v) => [v.tag, v.roles]));
  const flaggedComp = tg.flagged.tags.find((t) => t.tag === "competitor_mention");
  return (
    <div className={SCREEN}>
      <Head n={4} sub={<>Tags come from the Step 1 questions, not from guesswork. Each tag knows which roles need it. <T k="PII" /> is hashed before anyone sees it.</>} />
      <Panel title="From a question to the tags it needs" x={a} cue="question">
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-ink">
          <Chip tone="indigo">{tg.question.role}</Chip><b>“{tg.question.q}”</b><span aria-hidden className="text-ink-soft">→ needs</span>
          {tg.question.tags.map((t, k) => <span key={t} style={reveal(a, 500 + k * 250)}><Chip tone="teal">{t}</Chip></span>)}
        </p>
        <p className="mt-1 text-[11px] text-ink-soft" style={reveal(a, 1400)}>The vocabulary is {tg.vocab.length} tags, all from Step 1. {num(tg.pii)} emails and billing contacts are hashed; card digits never leave the record.</p>
      </Panel>
      <ul data-cue="examples" className={cx("grid gap-2 lg:grid-cols-3", FILL)}>
        {tg.examples.map((r, k) => (
          <li key={r.ref} style={reveal(b, k * 350)} className="flex min-h-0 flex-col rounded-2xl border border-paper-line bg-white p-2.5 text-[11px] shadow-card">
            <p className="flex items-center justify-between gap-1"><b className="text-ink">{r.source} <code className="font-mono font-normal text-ink-soft">{r.ref}</code></b><span className="text-ink-soft">{when(r.ts)}</span></p>
            <p className="mt-0.5 line-clamp-3 text-ink">{r.text}</p>
            <ul className="mt-1 space-y-0.5">
              {r.tags.filter((t) => t.tag !== "account").map((t) => (
                <li key={t.tag + (t.value ?? "")} className="flex items-center gap-1.5">
                  <Chip tone="teal" className="shrink-0">{t.tag}{t.value ? `: ${t.value}` : ""}</Chip>
                  <span aria-hidden className="block h-1.5 w-10 shrink-0 overflow-hidden rounded-full bg-paper-line"><span className="block h-full rounded-full bg-ok" style={{ width: `${pct(t.confidence)}%` }} /></span>
                  <span className="shrink-0 tabular-nums text-ink-soft">{t.confidence.toFixed(2)}</span>
                  <span className="min-w-0 truncate text-ink-soft" title={(roles.get(t.tag) ?? []).join(", ")}>{(roles.get(t.tag) ?? ["Everyone"]).slice(0, 3).join(", ")}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <Panel title="A human correction" x={c} cue="correct">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink">
          <span><b>{tg.flagged.source} {tg.flagged.ref}</b>, {tg.flagged.account}: “{tg.flagged.text}”</span>
          {flaggedComp && <Chip tone={fixed ? "ink" : "amber"} className={fixed ? "line-through" : ""}>competitor_mention: {flaggedComp.value} · {flaggedComp.confidence.toFixed(2)}</Chip>}
          <button type="button" data-cue="not-competitor" onClick={() => { onPause(); setMine(true); }} disabled={fixed} className={cx("min-h-[30px] rounded-lg px-3 font-semibold", fixed ? "bg-ok-soft text-tint-teal-ink" : "bg-brand text-white hover:bg-brand-deep")}>{fixed ? "✓ Marked by Rohan: not a competitor mention" : "Rep: not a competitor mention"}</button>
          {fixed && <span className="text-ink-soft">Goes to Step 7 as a rule.</span>}
        </div>
      </Panel>
      <HevoAdds n={4} x={c} />
    </div>
  );
}
