"use client";
/**
 * Step 6 of /revenue-gtm-demo: one request, two answers written live side by side. Left, an
 * assistant that sees CRM fields only; right, the Revenue Context Assistant with every source,
 * the playbook and the approved definitions. Then the ten checks, the "I don't know", the same
 * answer on Slack and as a voice brief, the answer as a rep sees it, and a rep asking about a deal
 * that is not theirs. Pause anywhere to pick another skill, role, surface or question.
 */
import { useEffect, useMemo, useState } from "react";
import { useNow } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import { score } from "@/lib/demos/revenue/checks";
import type { RevenueKB } from "@/lib/demos/revenue/kb";
import { ask, makeCtx } from "@/lib/demos/revenue/offlineCompiler";
import { forPersona, grade, question as questionById, QUESTIONS, type Grade } from "@/lib/demos/revenue/questions";
import { ROLES, VIEWERS, viewFor, type Role } from "@/lib/demos/revenue/roles";
import { ASK, CHAR_MS, DRAFT_DELAY, STEP_SCENES, TYPE_MS, type RScene } from "@/lib/demos/revenue/script";
import { SKILLS, runSkill, type SkillId } from "@/lib/demos/revenue/skills";
import type { SurfaceId } from "@/lib/demos/revenue/surfaces";
import { ScoreCard } from "./ScoreCard";
import { Pane } from "./SideBySide";
import { SurfaceBody, SurfaceTabs } from "./SurfacePreview";
import { useLive } from "./useLive";
import { cx } from "./parts";

const GRADE: Record<Grade, { text: string; cls: string }> = {
  correct: { text: "Matches the expected answer", cls: "bg-ok-soft text-tint-teal-ink" },
  abstained: { text: "Safe: says “I don't know” and names the owner", cls: "bg-tint-violet-soft text-tint-violet-ink" },
  wrong: { text: "Wrong against the expected answer", cls: "bg-bad-soft text-bad" },
};
const SHORT: Record<Role, string> = { rep: "Rep", manager: "Manager", revops: "RevOps", finance: "Finance", cro: "CRO" };

export interface WorkbenchProps {
  kb: RevenueKB;
  scene: RScene;
  persona: Role;
  skill: SkillId;
  /** Run a skill (replays the writing). */
  onSkill: (s: SkillId) => void;
  onPause: () => void;
  onWhy: () => void;
  live: boolean;
  liveOn: boolean;
}

export function Workbench({ kb, scene, persona, skill, onSkill, onPause, onWhy, live, liveOn }: WorkbenchProps) {
  const t = useNow();
  const idx = STEP_SCENES[6].indexOf(scene.id);
  const acted = (k: number) => idx > k || (idx === k && t >= ACT);
  // What the visitor picks while paused wins over the walkthrough, until the next moment.
  const [mine, setMine] = useState<{ role?: Role; surface?: SurfaceId; ask?: string; edit?: string }>({});
  useEffect(() => setMine({}), [scene.id]);
  const pick = (m: typeof mine) => { onPause(); setMine((x) => ({ ...x, ...m })); };

  const role: Role = mine.role ?? (acted(7) ? "rep" : persona);
  const surface: SurfaceId = mine.surface ?? (idx === 5 ? (acted(5) ? "slack" : "web") : idx === 6 ? (acted(6) ? "voice" : "slack") : "web");
  const typed = idx === 8 ? Math.max(0, Math.min(ASK.length, Math.floor((t - ACT) / TYPE_MS))) : 0;
  const asked = idx === 8 && t >= ACT + ASK.length * TYPE_MS + 300;
  const question = mine.ask ?? (asked ? ASK : null);
  const chars = question || idx > 1 ? Infinity : idx === 1 ? Math.max(0, Math.floor((t - ACT - DRAFT_DELAY) / CHAR_MS)) : 0;

  const base = useMemo(() => makeCtx(kb), [kb]);
  const asRole = useMemo(() => makeCtx(kb, [], VIEWERS[role]), [kb, role]);
  const brief = useMemo(() => {
    const g = runSkill(base, skill, "generic"), d = runSkill(base, skill, "grounded");
    return { g, d, gs: score(base.kb, [], g), ds: score(base.kb, [], d) };
  }, [base, skill]);
  const qa = useMemo(() => {
    if (!question) return null;
    const q = QUESTIONS.find((x) => x.text.toLowerCase() === question.toLowerCase()) ?? null;
    return { q, g: ask(asRole, question, "generic"), d: ask(asRole, question, "grounded") };
  }, [asRole, question]);
  const offline = qa?.d ?? brief.d, generic = qa?.g ?? brief.g;
  const { answer: grounded, state: liveState } = useLive(live && liveOn && chars === Infinity, live && liveOn ? (question ? { kind: "typed", id: "typed", text: question, role, rules: [] } : { kind: "skill", id: skill, role, rules: [] }) : null, offline);
  const view = viewFor(asRole.kb, grounded, VIEWERS[role]);
  const scoring = idx >= 3 && !qa;
  const count = (n: number) => (idx === 3 && t !== Infinity ? Math.min(n, Math.round((n * Math.max(0, t - ACT)) / 900)) : n);
  const gapAt = view.lines.findIndex((l) => l.kind === "abstain");
  const citeAt = view.lines.findIndex((l) => l.opps?.includes("OPP-101"));
  const examples = [...forPersona(persona).map((q) => q.text), questionById("ab-1").text, ASK];

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <h2 className="text-xs font-bold uppercase tracking-widest text-glow">Step 6 · Retrieval &amp; answer</h2>
        <button type="button" onClick={onWhy} className="inline-flex min-h-[28px] items-center gap-1 rounded-md text-xs font-semibold text-brand-deep hover:underline"><span aria-hidden>ⓘ</span> Why this step?</button>
        <div role="radiogroup" aria-label="View as" className="ml-auto flex gap-0.5 rounded-lg bg-paper-peri p-0.5">
          {ROLES.map((r) => (
            <button key={r} type="button" role="radio" aria-checked={role === r} data-cue={`role-${r}`} onClick={() => pick({ role: r })} title={`View as ${VIEWERS[r].name}`}
              className={cx("min-h-[28px] rounded-md px-1.5 text-[11px] font-semibold sm:px-2 sm:text-xs", role === r ? "bg-white text-brand-deep shadow-sm" : "text-ink hover:text-brand-deep")}>{SHORT[r]}</button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <div role="radiogroup" aria-label="Skill" className="-mx-1 flex min-w-0 flex-1 gap-1 overflow-x-auto px-1 [scrollbar-width:none]">
          {SKILLS.map((s) => {
            const on = !question && s.id === skill && acted(0);
            return (
              <button key={s.id} type="button" role="radio" aria-checked={on} data-cue={`skill-${s.id}`} onClick={() => { setMine({}); onSkill(s.id); }}
                className={cx("shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold", on ? "border-brand bg-brand-soft text-brand-deep" : "border-paper-line bg-white text-ink hover:border-brand/40")}><span aria-hidden>{s.emoji}</span> {s.name}</button>
            );
          })}
        </div>
        <button type="button" data-cue="run" onClick={() => { setMine({}); onSkill(skill); }} className={cx("inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-deep", idx === 1 && t >= ACT && t < ACT + 300 && "scale-95")}>Write it <span aria-hidden>▶</span></button>
      </div>
      <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); const q = (mine.edit ?? "").trim(); if (q) pick({ ask: q, edit: undefined }); }}>
        <div data-cue="input-ask" className="min-w-0 flex-1">
          <label htmlFor="revenue-ask" className="sr-only">Ask your own question</label>
          <input id="revenue-ask" value={mine.edit ?? (idx === 8 ? ASK.slice(0, typed) : question ?? "")} autoComplete="off" spellCheck={false}
            onChange={(e) => setMine((x) => ({ ...x, edit: e.target.value }))} onFocus={() => { onPause(); setMine((x) => ({ ...x, edit: x.edit ?? "" })); }}
            placeholder="Or ask a question, e.g. Do we have 3x coverage?" className="h-9 w-full rounded-lg border border-paper-line bg-white px-3 text-sm text-ink placeholder:text-ink-soft focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20" />
        </div>
        <button type="submit" className="h-9 shrink-0 rounded-lg border border-brand/30 bg-white px-3 text-xs font-semibold text-brand-deep hover:bg-brand-soft">Ask</button>
      </form>
      <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]" role="group" aria-label={`${VIEWERS[persona].label} questions`}>
        {examples.map((q) => <button key={q} type="button" aria-pressed={question === q} onClick={() => pick({ ask: q, edit: undefined })} className={cx("shrink-0 rounded-full border px-2.5 py-0.5 text-[11px]", question === q ? "border-brand bg-brand-soft text-brand-deep" : "border-paper-line bg-white text-ink hover:border-brand/40")}>{q}</button>)}
      </div>
      <div data-cue="scores" className="grid min-h-0 flex-1 grid-rows-2 gap-2 md:grid-cols-2 md:grid-rows-1 md:gap-3">
        <Pane mode="generic" lines={generic.lines} chars={chars} placeholder="Pick a skill or ask a question."
          top={scoring ? <div className="mb-1.5"><ScoreCard score={brief.gs} label="generic" shown={count(brief.gs.score)} /></div> : qa?.q && <Grade g={grade(qa.q, generic)} />} />
        <Pane mode="grounded" lines={view.lines} chars={chars} placeholder="Pick a skill or ask a question."
          badge={grounded.engine === "live" ? <span className="rounded-full bg-tint-cyan-soft px-2 py-0.5 text-[11px] font-semibold text-tint-cyan-ink">Live AI wording</span> : liveState === "busy" ? <span className="text-[11px] text-ink-soft" role="status">Live AI is rewording…</span> : null}
          tabs={chars === Infinity ? <SurfaceTabs tab={surface} onTab={(s) => pick({ surface: s })} idPrefix="s6" /> : undefined}
          panel={chars === Infinity ? { id: "s6-panel", labelledBy: `s6-tab-${surface}` } : undefined}
          top={scoring && surface === "web" ? <div className="mb-1.5"><ScoreCard score={brief.ds} label="grounded" shown={count(brief.ds.score)} /></div> : qa?.q && !qa.d.refused && surface === "web" ? <Grade g={grade(qa.q, grounded)} /> : null}
          body={surface !== "web" && chars === Infinity ? <SurfaceBody answer={grounded} view={view} tab={surface} /> : undefined}
          cue={(_, k) => ({ cue: k === gapAt ? "gap" : undefined, citeCue: k === citeAt ? "cite" : undefined, open: k === citeAt && idx === 2 && t >= ACT })}
          foot={(view.hidden > 0 || view.redacted > 0 || qa?.d.routedTo) && surface === "web" ? (
            <p className="mt-1.5 rounded-lg bg-paper-peri px-2.5 py-1 text-[11px] text-ink">
              {qa?.d.routedTo && `Closest question with rules: “${qa.d.routedTo}”. `}
              {view.hidden > 0 && `${view.hidden} line${view.hidden === 1 ? "" : "s"} about other reps' deals hidden for ${VIEWERS[role].label}. `}
              {view.redacted > 0 && "Discount numbers are shown to Finance and the deal owner only."}
            </p>
          ) : null} />
      </div>
    </div>
  );
}

function Grade({ g }: { g: Grade }) {
  return <p className={cx("mb-1.5 inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold", GRADE[g].cls)} data-testid="grade">{GRADE[g].text}</p>;
}
