"use client";
/**
 * /revenue-gtm-demo: the Revenue Context Assistant on Keyline Identity's Q3 forecast week, played
 * like /procurement-demo (see components/demo-player). The app's eight steps on revenue data, with
 * Step 6 at the heart of it: the same request answered from CRM fields only and with the whole
 * revenue context, side by side. Everything is worked out in the browser from typed seed data;
 * with an AI key configured, a Live AI toggle rewords Step 6's grounded answers server-side.
 */
import { useMemo, useState } from "react";
import { Player } from "@/components/demo-player/Player";
import { StepWhyDialog } from "@/components/StepWhy";
import { DATA, SOURCES } from "@/lib/demos/revenue/data";
import { buildRevenueKB } from "@/lib/demos/revenue/kb";
import { makeCtx } from "@/lib/demos/revenue/offlineCompiler";
import type { Role } from "@/lib/demos/revenue/roles";
import { score } from "@/lib/demos/revenue/checks";
import { ANSWER_STEP, END_LINE, R_STEPS, beats as makeBeats, type DemoFacts } from "@/lib/demos/revenue/script";
import { SKILLS, runSkill, type SkillId } from "@/lib/demos/revenue/skills";
import { whyExamples, type StepSlug } from "@/lib/demos/revenue/steps";
import { STEPS } from "@/lib/steps";
import { ExtractScreen } from "./ExtractScreen";
import { HealthScreen } from "./HealthScreen";
import { ModelScreen } from "./ModelScreen";
import { DiscoverScreen, LaunchScreen, LearnScreen } from "./Screens";
import { SourcesScreen } from "./SourcesScreen";
import { Workbench } from "./Workbench";
import { cx } from "./parts";

const KB = buildRevenueKB(DATA);

export function RevenueDemo({ facts, live }: { facts: DemoFacts; live: boolean }) {
  const [persona, setPersona] = useState<Role>("manager");
  const [skill, setSkill] = useState<SkillId>("forecast-prep");
  const [liveOn, setLiveOn] = useState(false);
  const [why, setWhy] = useState<number | null>(null);
  const base = useMemo(() => makeCtx(KB), []);
  // Step 6 runs the chosen skill: its scores go in a caption, and its length sets how long it writes.
  const run = useMemo(() => {
    const g = runSkill(base, skill, "generic"), d = runSkill(base, skill, "grounded");
    const chars = (a: typeof g) => a.lines.reduce((n, l) => n + l.text.length, 0);
    return { skill, name: SKILLS.find((s) => s.id === skill)!.name, generic: score(base.kb, [], g).score, grounded: score(base.kb, [], d).score, chars: Math.max(chars(g), chars(d)) };
  }, [base, skill]);
  const beats = useMemo(() => makeBeats(facts, run), [facts, run]);
  const examples = useMemo(() => whyExamples(KB, base.book, SOURCES), [base]);
  const slug = why ? (STEPS[why - 1].slug as StepSlug) : null;

  return (
    <Player
      title={<>Revenue Context Assistant <span className="font-sans text-sm font-normal text-ink-soft">· revenue demo</span></>}
      tagline={END_LINE} steps={R_STEPS} beats={beats} keyStep={ANSWER_STEP} skipLabel="Skip to Step 6: generic AI vs revenue context"
      cover={{ emoji: "📊", title: "Keyline Identity", text: `A fictional identity-software company in its Q3 forecast week, with ${facts.sources} sources and 10 planted traps: CRM, calls, email, Slack, finance, contracts, usage, forecasts, the playbook and a glossary.` }}
      endNote="Keyline Identity, its customers and its people are fictional, and every record is synthetic. Answers are worked out in your browser from those records."
      endActions={(ctl) => <button onClick={() => ctl.showScene("a-ask")} className="inline-flex min-h-[40px] items-center rounded-full bg-white px-5 text-sm font-bold text-brand-deep shadow-lift hover:bg-brand-soft">✍️ Ask your own question</button>}
      fullStep={(n) => n === ANSWER_STEP} keysOff={why !== null}
      headerExtra={<>
        <span className="hidden shrink-0 rounded-full bg-tint-violet-soft px-2.5 py-1 text-xs font-semibold text-tint-violet-ink sm:inline-flex" title={`${facts.pii} emails, phone numbers, names and handles removed from ${facts.texts} texts before anything reads them.`} data-testid="pii-badge">PII removed: {facts.pii}</span>
        {live && (
          <button type="button" role="switch" aria-checked={liveOn} onClick={() => setLiveOn((v) => !v)} className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border border-paper-line bg-white px-2.5 text-xs font-semibold text-ink">
            <span aria-hidden className={cx("relative h-4 w-7 rounded-full transition-colors", liveOn ? "bg-brand" : "bg-paper-line")}><span className={cx("absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-[left]", liveOn ? "left-[0.85rem]" : "left-0.5")} /></span>
            Live AI
          </button>
        )}
      </>}
      renderScreen={(scene, step, ctl) => {
        const onWhy = () => { ctl.pause(); setWhy(step); };
        switch (step) {
          case 1: return <DiscoverScreen scene={scene.id} kb={KB} persona={persona} onPersona={(r) => { ctl.pause(); setPersona(r); }} onWhy={onWhy} />;
          case 2: return <ModelScreen scene={scene.id} kb={KB} persona={persona} onWhy={onWhy} onScene={ctl.showScene} />;
          case 3: return <SourcesScreen scene={scene.id} kb={KB} facts={facts} onWhy={onWhy} onPause={ctl.pause} />;
          case 4: return <ExtractScreen scene={scene.id} kb={KB} book={base.book} persona={persona} onWhy={onWhy} />;
          case 5: return <HealthScreen scene={scene.id} kb={KB} book={base.book} facts={facts} onWhy={onWhy} onScene={ctl.showScene} />;
          case 6: return <Workbench kb={KB} scene={scene} persona={persona} skill={skill} onSkill={(s) => { setSkill(s); ctl.playScene("a-draft"); }} onPause={ctl.pause} onWhy={onWhy} live={live} liveOn={liveOn} />;
          case 7: return <LearnScreen scene={scene.id} kb={KB} facts={facts} onWhy={onWhy} />;
          default: return <LaunchScreen scene={scene.id} kb={KB} facts={facts} persona={persona} onWhy={onWhy} />;
        }
      }}>
      {slug && <StepWhyDialog slug={slug} open onClose={() => setWhy(null)} example={{ label: "In Keyline's forecast week", ...examples[slug] }} />}
    </Player>
  );
}
