"use client";
/**
 * Step 1 as a discovery journey: one decision per screen, each answer shaping the next.
 *   world → areas → questions → meaning (only if relevant) → summary → next (hand-off to Step 2)
 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { IntentMap } from "@/components/IntentMap";
import { PageActions } from "@/components/PageActions";
import { Wis } from "@/components/Wis";
import Image from "next/image";
import { VoiceButton } from "@/components/VoiceButton";
import { Button, cx, ErrorNote, Spinner } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useApp } from "@/lib/client/store";
import type { DomainPack } from "@/lib/content";
import * as I from "@/lib/engine/intent";
import { tintAt, type Tint } from "@/lib/tints";

const STAGES: I.Stage[] = ["world", "areas", "questions", "meaning", "summary"];
const WORLDS = [
  { domain: "drilling", title: "Energy & Operations", blurb: "Rigs, wells, maintenance, production", image: "/images/worlds/energy.webp" },
  { domain: "lending", title: "Financial Services", blurb: "Loans, risk, underwriting, compliance", image: "/images/worlds/lending.webp" },
  { domain: "sales", title: "B2B Sales & Identity", blurb: "Accounts, pipeline, customers, revenue", image: "/images/worlds/sales.webp" },
] as const;
const imageOf = (domain: string) => WORLDS.find((w) => w.domain === domain)?.image ?? WORLDS[0].image;

/**
 * Once an industry is chosen, its photo fills the screen behind the journey: lightly blurred, under a
 * deep indigo tint so white text on it stays above 4.5:1 while the photo still reads clearly.
 */
function Backdrop({ domain }: { domain: string }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-ink">
      <Image src={imageOf(domain)} alt="" fill priority sizes="100vw" className="scale-105 object-cover blur-[3px]" />
      <div className="absolute inset-0 bg-gradient-to-b from-ink/75 via-ink/60 to-ink/80" />
    </div>
  );
}
const DEMO_DOMAIN = "drilling";

export default function DiscoverPage() {
  const { intent, set, loadPack, packs, hydrated } = useApp();
  const pack = intent ? packs[intent.domain] : undefined;
  const stage: I.Stage = intent?.stage ?? "world";

  useEffect(() => {
    if (intent && !pack) loadPack(intent.domain).catch(() => {});
  }, [intent, pack, loadPack]);

  if (!hydrated) return <Spinner />;
  if (intent && !pack) return <Spinner label="Loading" />;
  const go = (s: I.Stage) => intent && set({ intent: { ...intent, stage: s } });

  return (
    <div className="mx-auto max-w-6xl">
      {intent && pack && stage !== "world" && <Backdrop domain={pack.domain} />}
      {(stage === "world" || !intent || !pack) && <World />}
      {intent && pack && stage === "areas" && <Areas pack={pack} st={intent} go={go} />}
      {intent && pack && stage === "questions" && <Questions pack={pack} st={intent} go={go} />}
      {intent && pack && stage === "meaning" && <Meaning pack={pack} st={intent} go={go} />}
      {intent && pack && stage === "summary" && <Summary pack={pack} st={intent} go={go} />}
      {intent && pack && stage === "next" && <Next pack={pack} go={go} />}
    </div>
  );
}

// ------------------------------------------------------------------ frame
/** The screen last shown: moving to a new one scrolls to the top and moves focus to its heading. */
let shownStage: I.Stage | null = null;

function Frame({ stage, title, intro, children, back, primary }: { stage: I.Stage; title: string; intro?: ReactNode; children: ReactNode; back?: () => void; primary?: ReactNode }) {
  const idx = STAGES.indexOf(stage);
  // Every screen after the first sits on the industry photo: text there is white.
  const onPhoto = stage !== "world";
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (shownStage && shownStage !== stage) {
      window.scrollTo({ top: 0 });
      heading.current?.focus({ preventScroll: true });
    }
    shownStage = stage;
  }, [stage]);
  return (
    <section key={stage} className={cx("animate-stage-in py-2 sm:py-4", onPhoto && "on-photo")} aria-labelledby="discover-title">
      <div className="flex items-center gap-3">
        <span className={cx("text-xs font-semibold uppercase tracking-widest", onPhoto ? "text-white" : "text-brand-deep")}>{idx >= 0 ? `Discover · ${idx + 1} of ${STAGES.length}` : "Next"}</span>
        <ol className="flex items-center" aria-hidden>
          {STAGES.map((s, i) => (
            <li key={s} className="flex items-center">
              {i > 0 && <span className={cx("h-0.5 w-5 sm:w-8", i <= idx || idx < 0 ? (onPhoto ? "bg-white" : "bg-brand") : onPhoto ? "bg-white/35" : "bg-ink/20")} />}
              <span className={cx("h-2.5 w-2.5 rounded-full", i === idx ? (onPhoto ? "bg-white ring-4 ring-white/30" : "bg-brand ring-4 ring-brand/15") : i < idx || idx < 0 ? (onPhoto ? "bg-white" : "bg-brand") : onPhoto ? "bg-white/35" : "bg-ink/20")} />
            </li>
          ))}
        </ol>
      </div>
      <h1 id="discover-title" ref={heading} tabIndex={-1} className={cx("mt-4 font-serif text-3xl font-semibold leading-tight outline-none sm:text-4xl lg:text-5xl", onPhoto ? "text-white drop-shadow-sm" : "text-ink")}>{title}</h1>
      {intro && <p className={cx("mt-2 max-w-2xl sm:text-lg", onPhoto ? "text-white" : "text-ink")}>{intro}</p>}
      <div className="mt-6">{children}</div>
      {(back || primary) && (
        <PageActions>
          {back ? <Button variant="secondary" onClick={back} className="min-h-[44px]">← Back</Button> : <span />}
          {primary}
        </PageActions>
      )}
    </section>
  );
}

const Primary = ({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <Button variant="primary" className="min-h-[44px] px-5" {...p}>{children}</Button>
);

function Check({ on, tint }: { on: boolean; tint?: Tint }) {
  return (
    <span className={cx("grid h-6 w-6 shrink-0 place-items-center rounded-full border transition-colors duration-150", on ? (tint?.check ?? "border-brand bg-brand text-white") : "border-paper-edge bg-white text-transparent")} aria-hidden>
      <Icon name="check" className="h-4 w-4" />
    </span>
  );
}

// ------------------------------------------------------------------ 1. world
function World() {
  const { intent, set, loadPack } = useApp();
  const [other, setOther] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const choose = async (domain: string, seeds: string[] = []) => {
    setBusy(true);
    setError(null);
    try {
      const p = await loadPack(domain);
      // Picking the same world again keeps your answers; a different one starts fresh.
      if (intent?.domain === domain && !seeds.length) set({ intent: { ...intent, stage: "areas" } });
      else set({ intent: { ...I.initIntent(p, seeds), stage: "areas" }, ranking: [] });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const guess = async () => {
    setBusy(true);
    setNote(null);
    try {
      const { ranking } = await api<{ ranking: { domain: string; score: number }[] }>("/api/intent/guess", { method: "POST", json: { texts: [text] } });
      const top = ranking[0];
      if (!top || top.score < 0.5) {
        setNote("We don't have a pack for that kind of business yet. Pick the closest world above, or explore with the energy demo.");
        return;
      }
      set({ ranking });
      await choose(top.domain, [text]);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Frame stage="world" title="What industry do you work in?" intro="This helps us understand your data, terminology and the questions you care about.">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {WORLDS.map(({ domain, title, blurb, image }) => {
          const on = intent?.domain === domain;
          return (
            <button key={domain} onClick={() => choose(domain)} disabled={busy} aria-pressed={on}
              className={cx("group relative flex min-h-[260px] flex-col justify-end overflow-hidden rounded-2xl border text-left shadow-card transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-lift disabled:opacity-60 sm:min-h-[300px]", on ? "border-brand ring-2 ring-brand/40" : "border-paper-line")}>
              <Image src={image} alt="" fill sizes="(min-width: 1280px) 25vw, (min-width: 640px) 50vw, 100vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />
              <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink/95 via-ink/55 via-45% to-transparent" />
              {on && <span className="absolute right-3 top-3"><Check on /></span>}
              <span className="relative p-4 sm:p-5">
                <span className="block font-serif text-xl font-semibold text-white">{title}</span>
                <span className="mt-1 block text-sm text-white/85">{blurb}</span>
              </span>
            </button>
          );
        })}
        <div className={cx("flex min-h-[260px] rounded-2xl border-2 p-4 shadow-card sm:min-h-[300px] sm:p-5", tintAt(2).card, other && cx("ring-4", tintAt(2).ring))}>
          {!other ? (
            <button onClick={() => setOther(true)} className="flex w-full flex-col items-center justify-center gap-3 text-center">
              <span className={cx("grid h-16 w-16 place-items-center rounded-2xl shadow-sm", tintAt(2).tile)}><Icon name="compass" className="h-9 w-9" /></span>
              <span className="font-serif text-xl font-semibold">Something else</span>
              <span className={cx("text-sm font-medium", tintAt(2).ink)}>Tell us about your business</span>
            </button>
          ) : (
            <form className="flex w-full flex-col gap-2" onSubmit={(e) => (e.preventDefault(), text.trim() && guess())}>
              <label htmlFor="world-other" className="text-sm font-semibold">Tell us about your business</label>
              <textarea id="world-other" value={text} onChange={(e) => setText(e.target.value)} rows={4} autoFocus
                placeholder="e.g. We underwrite mortgages and track pull-through by branch" className="flex-1 rounded-xl border border-paper-line bg-white p-3 text-sm" />
              <Button type="submit" variant="primary" disabled={busy || !text.trim()}>{busy ? "Thinking…" : "Find my world"}</Button>
            </form>
          )}
        </div>
      </div>
      {note && <p className="mt-4 rounded-xl bg-paper-blue px-3 py-2 text-sm text-ink-soft" role="status">{note} <button className="font-medium text-brand underline" onClick={() => choose(DEMO_DOMAIN)}>Use the energy demo</button></p>}
      <div className="mt-3"><ErrorNote error={error} /></div>
    </Frame>
  );
}

// ------------------------------------------------------------------ 2. areas
function Areas({ pack, st, go }: { pack: DomainPack; st: I.IntentState; go: (s: I.Stage) => void }) {
  const { set } = useApp();
  const chosen = st.subdomains ?? [];
  const [other, setOther] = useState("");
  const toggle = (id: string) => set({ intent: I.setSubdomains(pack, st, chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]) });
  const next = () => {
    let s = st;
    if (other.trim()) s = I.addQuestion(pack, s, other.trim());
    set({ intent: { ...s, stage: "questions" } });
  };
  return (
    <Frame stage="areas" title="Which parts of the business do you work with?" intro="Pick what's most relevant. This decides which questions and context come next."
      back={() => go("world")} primary={<Primary onClick={next} disabled={!chosen.length && !other.trim()}>Continue →</Primary>}>
      <fieldset>
        <legend className="sr-only">Parts of the business (choose one or more)</legend>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(pack.subdomains ?? []).map((sd, i) => {
            const on = chosen.includes(sd.id);
            const qs = sd.questions.length;
            const t = tintAt(i);
            return (
              <button key={sd.id} type="button" onClick={() => toggle(sd.id)} aria-pressed={on}
                className={cx("relative flex min-h-[168px] flex-col justify-between rounded-2xl border-2 p-5 text-left shadow-card transition-[border-color,background-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:shadow-lift", on ? cx(t.selected, "ring-4", t.ring) : t.card)}>
                <span className={cx("grid h-16 w-16 place-items-center rounded-2xl shadow-sm", t.tile)}><Icon name={sd.icon} className="h-9 w-9" /></span>
                <span className="mt-4">
                  <span className="block text-base font-semibold leading-snug text-ink">{sd.label}</span>
                  <span className={cx("mt-0.5 block text-xs font-medium", t.ink)}>{qs} {qs === 1 ? "question" : "questions"} to explore</span>
                </span>
                {on && <span className="absolute right-4 top-4"><Check on tint={t} /></span>}
              </button>
            );
          })}
          <label className={cx("flex min-h-[168px] flex-col justify-between rounded-2xl border-2 border-dashed p-5", tintAt(5).card)}>
            <span className={cx("grid h-16 w-16 place-items-center rounded-2xl shadow-sm", tintAt(5).tile)}><Icon name="people" className="h-9 w-9" /></span>
            <span className="mt-4 text-base font-semibold text-ink">Other</span>
            <input value={other} onChange={(e) => setOther(e.target.value)} placeholder="Type a question" className="mt-2 w-full rounded-lg border border-paper-edge bg-white px-3 py-2 text-sm placeholder:text-ink-faint" />
          </label>
        </div>
      </fieldset>
    </Frame>
  );
}

// ------------------------------------------------------------------ 3. questions
const PER_SECTION = 4;

/** Questions clubbed by the parts of the business chosen on the previous screen (each question appears once). */
function questionSections(pack: DomainPack, st: I.IntentState) {
  const byId = new Map(pack.candidate_questions.map((q) => [q.id, q]));
  const ids = st.subdomains?.length ? st.subdomains : (pack.subdomains ?? []).map((s) => s.id);
  const used = new Set<string>();
  const sections = ids
    .map((id) => pack.subdomains?.find((x) => x.id === id))
    .filter((sd): sd is NonNullable<typeof sd> => !!sd)
    .map((sd) => {
      const qs = sd.questions.filter((q) => byId.has(q) && !used.has(q)).map((q) => (used.add(q), byId.get(q)!));
      return { id: sd.id, label: sd.label, icon: sd.icon, qs, tint: tintAt(pack.subdomains!.indexOf(sd)) };
    })
    .filter((sec) => sec.qs.length);
  if (!sections.length) return { sections: [{ id: "all", label: "Questions", icon: "chat", qs: I.questionsFor(pack, st), tint: tintAt(0) }], rest: [] };
  return { sections, rest: pack.candidate_questions.filter((q) => !used.has(q.id)) };
}

function QuestionToggle({ q, on, onClick, tint }: { q: { id: string; text: string }; on: boolean; onClick: () => void; tint: Tint }) {
  return (
    <li>
      <button onClick={onClick} aria-pressed={on}
        className={cx("flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border-2 px-3.5 py-2.5 text-left text-sm text-ink transition-colors duration-150", on ? cx(tint.selected, "font-medium") : "border-white bg-white/90 hover:bg-white")}>
        <span>{q.text}</span><Check on={on} tint={tint} />
      </button>
    </li>
  );
}

function Questions({ pack, st, go }: { pack: DomainPack; st: I.IntentState; go: (s: I.Stage) => void }) {
  const { set, me } = useApp();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const { sections, rest } = useMemo(() => questionSections(pack, st), [pack, st.subdomains]); // eslint-disable-line react-hooks/exhaustive-deps
  const picked = I.confirmedQuestions(pack, st);
  const terms = [...new Set(picked.flatMap((q) => q.terms))].slice(0, 4);
  const toggle = (id: string) => set({ intent: I.toggleQuestion(pack, st, id) });
  const add = () => {
    if (!text.trim()) return;
    set({ intent: I.addQuestion(pack, st, text) });
    setText("");
    setAdding(false);
  };
  const next = () => set({ intent: { ...st, stage: I.nextMeaningQuestion(pack, st) ? "meaning" : "summary" } });
  const area = pack.subdomains?.find((x) => x.id === st.subdomains?.[0])?.label.toLowerCase();
  const showRest = !!open.more && rest.length > 0;
  const all = [...sections, ...(showRest ? [{ id: "more", label: "More questions", icon: "compass", qs: rest, tint: tintAt(4) }] : [])];
  const own = tintAt(5);
  return (
    <Frame stage="questions" title="What would you most like to know?" intro={`When you open your dashboard in the morning${area ? ` for ${area}` : ""}, what do you want answered? Pick a few, or add your own.`}
      back={() => go("areas")} primary={<Primary onClick={next} disabled={!picked.length}>Continue →</Primary>}>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {all.map((sec) => {
          const shown = open[sec.id] ? sec.qs : sec.qs.slice(0, PER_SECTION);
          const count = sec.qs.filter((q) => I.isSelected(st, q.id)).length;
          return (
            <section key={sec.id} aria-labelledby={`sec-${sec.id}`} className={cx("flex flex-col rounded-2xl border-2 p-4 shadow-card", sec.tint.card)}>
              <header className="mb-3 flex items-center gap-3">
                <span className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-xl shadow-sm", sec.tint.tile)}><Icon name={sec.icon} className="h-6 w-6" /></span>
                <h2 id={`sec-${sec.id}`} className="flex-1 font-semibold leading-snug text-ink">{sec.label}</h2>
                {count > 0 && <span className={cx("rounded-full px-2 py-0.5 text-xs font-semibold", sec.tint.badge)}>{count}<span className="sr-only"> selected</span></span>}
              </header>
              {shown.length > 0 && <ul className="space-y-2">{shown.map((q) => <QuestionToggle key={q.id} q={q} tint={sec.tint} on={I.isSelected(st, q.id)} onClick={() => toggle(q.id)} />)}</ul>}
              {sec.qs.length > PER_SECTION && (
                <button onClick={() => setOpen((o) => ({ ...o, [sec.id]: !o[sec.id] }))} aria-expanded={!!open[sec.id]}
                  className={cx("mt-3 self-start text-sm font-semibold hover:underline", sec.tint.ink)}>
                  {open[sec.id] ? "Show fewer" : `Show ${sec.qs.length - PER_SECTION} more`}
                </button>
              )}
            </section>
          );
        })}
        <section aria-labelledby="sec-own" className={cx("flex flex-col rounded-2xl border-2 border-dashed p-4 shadow-card", own.card)}>
          <header className="mb-3 flex items-center gap-3">
            <span className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-xl shadow-sm", own.tile)}><Icon name="plus" className="h-6 w-6" /></span>
            <h2 id="sec-own" className="flex-1 font-semibold text-ink">Your own questions</h2>
          </header>
          {st.seeds.length > 0 && (
            <ul className="mb-2 space-y-2">
              {st.seeds.map((s) => (
                <li key={s}>
                  <button onClick={() => set({ intent: I.removeQuestion(pack, st, s) })} aria-pressed aria-label={`${s} (your question, select to remove)`}
                    className={cx("flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border-2 px-3.5 py-2.5 text-left text-sm font-medium text-ink", own.selected)}>
                    <span>{s}</span><Check on tint={own} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {adding ? (
            <form className="flex flex-wrap gap-2" onSubmit={(e) => (e.preventDefault(), add())}>
              <label htmlFor="own-q" className="sr-only">Your question</label>
              <input id="own-q" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your team's question" className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-paper-edge bg-white px-3 text-sm" />
              <VoiceButton enabled={!!me?.ai?.stt} onText={setText} />
              <Button type="submit" disabled={!text.trim()}>Add</Button>
            </form>
          ) : (
            <button onClick={() => setAdding(true)} className={cx("flex min-h-[48px] w-full items-center gap-2 rounded-xl border-2 border-dashed border-white bg-white/80 px-3.5 text-sm font-medium hover:bg-white", own.ink)}>
              <Icon name="plus" className="h-4 w-4" /> Add your own question
            </button>
          )}
        </section>
      </div>
      {rest.length > 0 && (
        <button onClick={() => setOpen((o) => ({ ...o, more: !o.more }))} aria-expanded={showRest} className="mt-4 min-h-[44px] rounded-xl px-1 text-sm font-semibold text-white underline-offset-4 hover:underline">
          {showRest ? "Hide questions from other areas" : `See ${rest.length} questions from other areas`}
        </button>
      )}
      {terms.length > 0 && (
        <p className="mt-2 text-sm text-white" role="status">
          These hinge on what your team means by <strong className="text-white">{terms.join(", ")}</strong>.
        </p>
      )}
    </Frame>
  );
}

// ------------------------------------------------------------------ 4. meaning
function Meaning({ pack, st, go }: { pack: DomainPack; st: I.IntentState; go: (s: I.Stage) => void }) {
  const { set, me } = useApp();
  const amb = I.nextMeaningQuestion(pack, st);
  const [choice, setChoice] = useState<string | null>(null);
  const [worded, setWorded] = useState<string | null>(null);
  useEffect(() => {
    setChoice(null);
    setWorded(null);
    if (!amb || !me?.ai?.llm) return;
    api<{ question: string }>("/api/intent/rephrase", { method: "POST", json: { domain: pack.domain, term: amb.term, seeds: I.confirmedQuestions(pack, st).map((q) => q.text) } })
      .then((r) => setWorded(r.question))
      .catch(() => {});
  }, [amb?.term]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!amb) go("summary");
  }, [amb]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!amb) return null;

  const settled = Object.keys(st.pinned).length + (st.unresolved ?? []).length;
  const back = () => {
    // Step back through the meanings already answered, then to the questions.
    const last = [...(st.unresolved ?? []), ...Object.keys(st.pinned)].pop();
    if (!last) return go("questions");
    const pinned = { ...st.pinned };
    delete pinned[last];
    set({ intent: { ...st, pinned, unresolved: (st.unresolved ?? []).filter((t) => t !== last) } });
  };
  const next = () => {
    if (!choice) return;
    const s = choice === "depends" ? I.leaveOpen(st, amb.term) : I.pin(pack, st, amb.term, choice);
    set({ intent: { ...s, stage: I.nextMeaningQuestion(pack, s) ? "meaning" : "summary" } });
  };
  const options = [...amb.options.map((o) => ({ id: o.id, label: o.label, hint: o.definition })), { id: "depends", label: "It depends on the report", hint: "Keep both; we'll ask when it matters." }];
  return (
    <Frame stage="meaning" title="Same word, different meaning"
      intro={<>To give the right answers we need to know how your team uses key terms. {settled === 0 ? "Let's start" : "Next"} with <strong className="text-white">{amb.term}</strong>.</>}
      back={back} primary={<Primary onClick={next} disabled={!choice}>Continue →</Primary>}>
      <div className="grid gap-4 sm:grid-cols-[1fr_1.1fr]">
        <div className="relative min-h-[220px] overflow-hidden rounded-2xl sm:min-h-[300px]">
          <Image src={imageOf(pack.domain)} alt="" fill sizes="(min-width: 640px) 45vw, 100vw" className="object-cover" />
          <p className="absolute inset-x-0 top-0 bg-ink/85 p-5 font-serif text-xl leading-snug text-white">
            {worded ?? `When your team says ${amb.term}, which do you mean?`}
          </p>
        </div>
        <fieldset>
          <legend className="sr-only">{worded ?? amb.question.replace(/\*/g, "")}</legend>
          <div className="space-y-2">
            {options.map((o, i) => {
              const t = o.id === "depends" ? tintAt(4) : tintAt(i === 0 ? 0 : 1);
              const on = choice === o.id;
              return (
                <label key={o.id} className={cx("flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 shadow-card transition-[border-color,background-color] duration-150", on ? cx(t.selected, "ring-4", t.ring) : t.card)}>
                  <input type="radio" name={`meaning-${amb.term}`} value={o.id} checked={on} onChange={() => setChoice(o.id)} className="mt-1 h-4 w-4 accent-brand" />
                  <span><span className="block font-semibold text-ink">{o.label}</span><span className={cx("block text-sm", t.ink)}>{o.hint}</span></span>
                </label>
              );
            })}
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-sm text-white"><Icon name="info" className="h-4 w-4" /> You can change this later.</p>
        </fieldset>
      </div>
    </Frame>
  );
}

// ------------------------------------------------------------------ 5. summary
function Summary({ pack, st, go }: { pack: DomainPack; st: I.IntentState; go: (s: I.Stage) => void }) {
  const { set } = useApp();
  const suggested = useMemo(() => I.suggestedPersonas(pack, st, 0.5).slice(0, 3), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [keep, setKeep] = useState<string[]>(() => {
    const acc = I.acceptedPersonas(pack, st).map((p) => p.id);
    return acc.length ? acc : suggested.slice(0, 2).map((p) => p.id);
  });
  const accepted = I.acceptedPersonas(pack, st).map((p) => p.id).join(",");
  const seen = useRef(new Set(accepted.split(",").filter(Boolean)));
  useEffect(() => {
    // A role Wis added arrives already accepted: tick it.
    const fresh = accepted.split(",").filter((id) => id && !seen.current.has(id));
    for (const id of fresh) seen.current.add(id);
    if (fresh.length) setKeep((k) => [...new Set([...k, ...fresh])]);
  }, [accepted]);
  const [extra, setExtra] = useState("");
  const [map, setMap] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const world = WORLDS.find((w) => w.domain === pack.domain);
  const qs = I.confirmedQuestions(pack, st);
  const defs = I.pinnedDefinitions(pack, st);
  const personas = [...suggested, ...I.acceptedPersonas(pack, st).filter((p) => !suggested.some((s) => s.id === p.id))];

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      let s = st;
      for (const p of personas) s = I.decidePersona(s, p.id, keep.includes(p.id) ? "accepted" : "rejected");
      if (extra.trim()) s = I.addPersona(s, extra.trim());
      const r = await api<{ reset: boolean }>("/api/intent/profile", { method: "POST", json: { state: s } });
      // A new industry means new data: earlier questions and predictions belong to the old one.
      set(r.reset ? { intent: { ...s, stage: "next" }, last: null, history: [], ladderPrediction: null, persona: null } : { intent: { ...s, stage: "next" } });
      await useApp.getState().refreshProgress();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Frame stage="summary" title="Here's what we've learned" intro="Your business profile is taking shape. We'll use it to decide which data, documents and definitions to look at first."
      back={() => go(Object.keys(st.pinned).length || (st.unresolved ?? []).length ? "meaning" : "questions")}
      primary={<Primary onClick={save} disabled={busy}>{busy ? "Saving…" : "Looks good →"}</Primary>}>
      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
      <div className="rounded-2xl border-2 border-white/60 bg-paper-card p-5 shadow-lift">
        <div className="flex items-center gap-3 pb-3">
          <span className="relative h-14 w-24 shrink-0 overflow-hidden rounded-xl"><Image src={imageOf(pack.domain)} alt="" fill sizes="96px" className="object-cover" /></span>
          <div><div className="text-xs font-medium text-ink-soft">Domain</div><div className="font-semibold">{world?.title ?? pack.name}</div></div>
        </div>
        <Row icon="chart" tint={0} label="Focus areas">{(st.subdomains ?? []).map((id) => pack.subdomains?.find((x) => x.id === id)?.label).filter(Boolean).join(", ") || "—"}</Row>
        <Row icon="chat" tint={1} label="Key questions"><ul className="list-disc pl-4">{qs.map((q) => <li key={q.id}>{q.text}</li>)}</ul></Row>
        {defs.length > 0 && <Row icon="book" tint={2} label={defs.length === 1 ? "Team definition" : "Team definitions"}>{defs.map((d) => <div key={d.term}><span className="capitalize">{d.term}</span> = {d.label.toLowerCase()}</div>)}</Row>}
        {(st.unresolved ?? []).length > 0 && <Row icon="info" tint={4} label="Still to settle">{st.unresolved!.join(", ")}: depends on the report; we&apos;ll ask when a question needs it.</Row>}
        <Row icon="people" tint={3} label="Who's asking (keep the ones that fit)">
          <div className="flex flex-wrap gap-2">
            {personas.map((p) => (
              <label key={p.id} className={cx("inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-full border px-3 text-sm", keep.includes(p.id) ? "border-tint-teal-solid bg-tint-teal-soft font-medium" : "border-paper-edge bg-white")}>
                <input type="checkbox" checked={keep.includes(p.id)} onChange={(e) => setKeep(e.target.checked ? [...keep, p.id] : keep.filter((x) => x !== p.id))} className="accent-brand" />
                {p.name}
              </label>
            ))}
            <input aria-label="Add a persona" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="+ add a role" className="min-h-[36px] rounded-full border border-dashed border-paper-line bg-white px-3 text-sm" />
          </div>
        </Row>
      </div>
      <div className="flex flex-col gap-3">
        <div className="rounded-2xl bg-gradient-to-br from-brand to-glow p-6 text-white shadow-lift">
          <div className="text-xs font-semibold uppercase tracking-widest text-white">In one line</div>
          <p className="mt-2 font-serif text-xl leading-snug">{I.closingLine(pack, st)}</p>
        </div>
        <button onClick={() => setMap((m) => !m)} aria-expanded={map} className="min-h-[44px] self-start rounded-xl px-1 text-sm font-semibold text-white underline-offset-4 hover:underline">{map ? "Hide the map" : "See it as a map"}</button>
        {map && <div className="rounded-2xl border border-paper-line bg-white p-2"><IntentMap {...I.intentMap(pack, st)} /></div>}
        <Wis refine={{ pack, st, onChange: (s) => set({ intent: s }) }} />
      </div>
      </div>
      <div className="mt-3"><ErrorNote error={error} /></div>
    </Frame>
  );
}

function Row({ icon, label, tint, children }: { icon: string; label: string; tint: number; children: ReactNode }) {
  const t = tintAt(tint);
  return (
    <div className="flex gap-3 border-t border-paper-line py-3 first:border-t-0">
      <span className={cx("grid h-9 w-9 shrink-0 place-items-center rounded-xl", t.tile)}><Icon name={icon} className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1"><div className={cx("text-xs font-semibold", t.ink)}>{label}</div><div className="mt-0.5 text-sm">{children}</div></div>
    </div>
  );
}

// ------------------------------------------------------------------ next
function Next({ pack, go }: { pack: DomainPack; go: (s: I.Stage) => void }) {
  // What Step 2 drafts from these answers: the structure first, the data after.
  const stack = [
    { icon: "book", title: "Concepts & terms", sub: "what words mean here" },
    { icon: "file", title: "Documents", sub: "types and their sections" },
    { icon: "people", title: "Entities & fields", sub: "IDs, names, units" },
    { icon: "chart", title: "Rules & metrics", sub: "conventions and calculations" },
  ];
  return (
    <Frame stage="next" title="Next: your context database" intro="We've learned what you're asking. Next, Wis drafts the structure your AI needs to read your business correctly, before we look at any data."
      back={() => go("summary")}
      primary={<Link href="/steps/model" className="inline-flex min-h-[44px] items-center rounded-xl bg-brand px-5 text-sm font-medium text-white shadow-sm hover:bg-brand-deep">Continue to your context database →</Link>}>
      <p className="mb-4 text-white" role="status">
        It comes from your industry and your answers, not from documents. Later steps run on <strong className="text-white">{pack.app_name}</strong>&apos;s synthetic data: {pack.summary}. All names and numbers are invented.
      </p>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stack.map((c, i) => (
          <li key={c.title} className={cx("animate-stage-in rounded-2xl border-2 p-5 shadow-lift", tintAt(i).card)} style={{ animationDelay: `${i * 60}ms` }}>
            <span className={cx("grid h-14 w-14 place-items-center rounded-2xl shadow-sm", tintAt(i).tile)}><Icon name={c.icon} className="h-8 w-8" /></span>
            <div className="mt-4 font-semibold text-ink">{c.title}</div>
            <div className={cx("text-sm font-medium", tintAt(i).ink)}>{c.sub}</div>
          </li>
        ))}
      </ul>
    </Frame>
  );
}
