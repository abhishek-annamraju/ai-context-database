"use client";
/**
 * Step 6: the same request answered twice. Skills (scored by the 10 checks), the persona's questions
 * (graded against the expected outcome), what changed since last week, and the "I don't know" cases.
 * The grounded answer previews on five surfaces and can be viewed as any role.
 */
import { useEffect, useMemo, useState } from "react";
import type { Answer } from "@/lib/demos/revenue/answer";
import { score } from "@/lib/demos/revenue/checks";
import type { LearnedRule } from "@/lib/demos/revenue/glossary";
import type { RevenueKB } from "@/lib/demos/revenue/kb";
import { answer as answerQ, ask, makeCtx } from "@/lib/demos/revenue/offlineCompiler";
import { ABSTAIN_CASES, forPersona, grade, question, type Grade } from "@/lib/demos/revenue/questions";
import { VIEWERS, viewFor, type Role } from "@/lib/demos/revenue/roles";
import { SKILLS, runSkill, type SkillId } from "@/lib/demos/revenue/skills";
import { AbstainCard } from "./AbstainCard";
import { PersonaPicker } from "./PersonaPicker";
import { ScoreCard } from "./ScoreCard";
import { Column, SideBySide } from "./SideBySide";
import { SnapshotDiff } from "./SnapshotDiff";
import { SurfacePreview } from "./SurfacePreview";
import { cx } from "./parts";

type Tab = "skills" | "questions" | "changes" | "unknown";
const TABS: { id: Tab; label: string }[] = [{ id: "skills", label: "Skills" }, { id: "questions", label: "Questions" }, { id: "changes", label: "What changed" }, { id: "unknown", label: "I don't know" }];

/** Live AI (only when a key is configured): same answer, reworded server-side, same citations. */
function useLive(on: boolean, req: { kind: "skill" | "question" | "typed"; id: string; text?: string; role: Role; rules: LearnedRule[] } | null, offline: Answer | null) {
  const [live, setLive] = useState<{ key: string; a: Answer } | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const key = req ? JSON.stringify(req) : "";
  useEffect(() => {
    if (!on || !req || !offline) return;
    let gone = false;
    setState("busy");
    fetch("/api/revenue-demo/live", { method: "POST", headers: { "content-type": "application/json" }, body: key })
      .then(async (r) => { if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Live AI failed"); return r.json(); })
      .then((a: Answer) => { if (!gone) { setLive({ key, a }); setState("idle"); } })
      .catch(() => { if (!gone) setState("error"); });
    return () => { gone = true; };
  }, [on, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { answer: on && live?.key === key ? live.a : offline, state: on ? state : "idle" };
}

const GRADE: Record<Grade, { text: string; cls: string }> = {
  correct: { text: "Matches the expected answer", cls: "bg-ok-soft text-tint-teal-ink" },
  abstained: { text: "Safe: said “I don't know” and named the owner", cls: "bg-tint-violet-soft text-tint-violet-ink" },
  wrong: { text: "Wrong against the expected answer", cls: "bg-bad-soft text-bad" },
};
const GradeBadge = ({ g }: { g: Grade }) => <p className={cx("mb-2 inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", GRADE[g].cls)} data-testid="grade">{GRADE[g].text}</p>;

export function StepAnswer({ kb, persona, rules, live, liveOn }: { kb: RevenueKB; persona: Role; rules: LearnedRule[]; live: boolean; liveOn: boolean }) {
  const [tab, setTab] = useState<Tab>("skills");
  const [role, setRole] = useState<Role>(persona);
  useEffect(() => setRole(persona), [persona]);
  const x = useMemo(() => makeCtx(kb, rules, VIEWERS[role]), [kb, rules, role]);
  const viewer = VIEWERS[role];

  // Skills
  const [skill, setSkill] = useState<SkillId>("forecast-prep");
  const skills = useMemo(() => SKILLS.map((s) => {
    const g = runSkill(x, s.id, "generic"), d = runSkill(x, s.id, "grounded");
    return { s, g, d, gs: score(x.kb, rules, g), ds: score(x.kb, rules, d) };
  }), [x, rules]);
  const cur = skills.find((k) => k.s.id === skill)!;

  // Questions
  const set = forPersona(persona);
  const [qid, setQid] = useState<string>(set[0].id);
  useEffect(() => setQid(forPersona(persona)[0].id), [persona]);
  const [typed, setTyped] = useState("");
  const [asked, setAsked] = useState<string | null>(null);
  const qa = useMemo(() => {
    if (asked) return { g: ask(x, asked, "generic"), d: ask(x, asked, "grounded"), q: null };
    const q = question(qid);
    return { g: answerQ(x, qid, "generic"), d: answerQ(x, qid, "grounded"), q };
  }, [x, qid, asked]);

  const liveReq = !live ? null : tab === "skills" ? { kind: "skill" as const, id: skill, role, rules } : tab === "questions" ? (asked ? { kind: "typed" as const, id: "typed", text: asked, role, rules } : { kind: "question" as const, id: qid, role, rules }) : null;
  const liveSkill = useLive(liveOn && tab === "skills", liveReq, cur.d);
  const liveQ = useLive(liveOn && tab === "questions", liveReq, qa.d);

  const go = (i: number) => { const n = TABS[(i + TABS.length) % TABS.length].id; setTab(n); document.getElementById(`s6-tab-${n}`)?.focus(); };
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-paper-line bg-white p-3 shadow-card">
        <PersonaPicker value={role} onChange={setRole} label="View as (what this role may see)" compact />
        <p className="mt-2 text-xs text-ink-soft">{viewer.role === "rep" ? `${viewer.name} sees only their own deals. Asking about another rep's deal gets a polite no.` : viewer.role === "finance" ? "Finance sees every deal, with discount detail." : `${viewer.label} sees every deal. Discount numbers are shown to Finance and the deal owner only.`}</p>
      </div>
      <div role="tablist" aria-label="Step 6 views" className="flex flex-wrap gap-1 rounded-2xl border border-paper-line bg-white p-1 shadow-card">
        {TABS.map((t, i) => (
          <button key={t.id} id={`s6-tab-${t.id}`} type="button" role="tab" aria-selected={tab === t.id} aria-controls="s6-panel" tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)} onKeyDown={(e) => { if (e.key === "ArrowRight") { e.preventDefault(); go(i + 1); } if (e.key === "ArrowLeft") { e.preventDefault(); go(i - 1); } }}
            className={cx("min-h-[44px] flex-1 rounded-xl px-3 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand", tab === t.id ? "bg-brand text-white" : "text-ink hover:bg-brand-soft")}>{t.label}</button>
        ))}
      </div>
      <div id="s6-panel" role="tabpanel" aria-labelledby={`s6-tab-${tab}`} className="min-w-0">
        {tab === "skills" && (
          <div className="space-y-3">
            <div role="radiogroup" aria-label="Skill" className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {skills.map((k) => (
                <button key={k.s.id} type="button" role="radio" aria-checked={skill === k.s.id} onClick={() => setSkill(k.s.id)}
                  className={cx("min-h-[44px] rounded-xl border px-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand", skill === k.s.id ? "border-brand bg-brand-soft" : "border-paper-line bg-white hover:border-brand/40")}>
                  <span className="block text-sm font-semibold text-ink"><span aria-hidden>{k.s.emoji}</span> {k.s.name}</span>
                  <span className={cx("block text-xs", skill === k.s.id ? "text-ink" : "text-ink-soft")}>Generic <b className="text-bad">{k.gs.score}/10</b> · Grounded <b className="text-tint-teal-ink">{k.ds.score}/10</b></span>
                </button>
              ))}
            </div>
            <SideBySide
              generic={<Column mode="generic" answer={cur.g} top={<ScoreCard score={cur.gs} label="generic" />} />}
              grounded={<Column mode="grounded" answer={liveSkill.answer!} view={viewFor(x.kb, liveSkill.answer!, viewer)}
                top={<><ScoreCard score={cur.ds} label="grounded" />{liveSkill.state !== "idle" && <LiveNote state={liveSkill.state} />}</>}
                bottom={<div className="mt-3"><SurfacePreview answer={liveSkill.answer!} view={viewFor(x.kb, liveSkill.answer!, viewer)} idPrefix="skill" /></div>} />}
            />
          </div>
        )}
        {tab === "questions" && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label={`${VIEWERS[persona].label} questions`}>
              {set.map((q) => (
                <button key={q.id} type="button" aria-pressed={!asked && qid === q.id} onClick={() => { setAsked(null); setQid(q.id); }}
                  className={cx("min-h-[40px] rounded-full border px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand", !asked && qid === q.id ? "border-brand bg-brand text-white" : "border-paper-line bg-white text-ink hover:border-brand/40")}>{q.text}</button>
              ))}
            </div>
            <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) setAsked(typed.trim()); }}>
              <label htmlFor="ask-box" className="sr-only">Ask your own question</label>
              <input id="ask-box" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Or ask your own, e.g. What changed in Meridian this week?" className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-paper-line bg-white px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand" />
              <button type="submit" className="min-h-[44px] rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Ask</button>
            </form>
            <p className="text-xs text-ink-soft">Tagged traps: {qa.q ? (qa.q.traps.join(", ") || "none") : "typed question"}</p>
            <SideBySide
              generic={<Column mode="generic" answer={qa.g} top={qa.q && <GradeBadge g={grade(qa.q, qa.g)} />} />}
              grounded={<Column mode="grounded" answer={liveQ.answer!} view={viewFor(x.kb, liveQ.answer!, viewer)} top={<>{qa.q && !qa.d.refused && <GradeBadge g={grade(qa.q, qa.d)} />}{liveQ.state !== "idle" && <LiveNote state={liveQ.state} />}</>}
                bottom={<div className="mt-3"><SurfacePreview answer={liveQ.answer!} view={viewFor(x.kb, liveQ.answer!, viewer)} idPrefix="question" /></div>} />}
            />
          </div>
        )}
        {tab === "changes" && <SnapshotDiff kb={x.kb} book={x.book} />}
        {tab === "unknown" && (
          <div className="grid gap-3 lg:grid-cols-2">
            {ABSTAIN_CASES.map((q) => <AbstainCard key={q.id} question={q.text} grounded={answerQ(x, q.id, "grounded")} generic={answerQ(x, q.id, "generic")} />)}
          </div>
        )}
      </div>
    </div>
  );
}

function LiveNote({ state }: { state: "busy" | "error" | "idle" }) {
  return <p className={cx("my-2 rounded-lg px-2.5 py-1 text-xs", state === "error" ? "bg-warn-soft text-warn" : "bg-tint-cyan-soft text-tint-cyan-ink")} role="status">{state === "busy" ? "Live AI is rewording this answer. The facts and citations stay the same." : "Live AI is not available right now. Showing the offline answer."}</p>;
}
