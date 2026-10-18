"use client";
/**
 * Step 1 as a discovery journey: one decision per screen, each answer shaping the next.
 *   world → areas → questions → meaning (only if relevant) → summary → next (hand-off to Step 2)
 */
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { IntentMap } from "@/components/IntentMap";
import { HouseScene, RigScene, SkylineScene } from "@/components/Scenes";
import { VoiceButton } from "@/components/VoiceButton";
import { Button, cx, ErrorNote, Spinner } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useApp } from "@/lib/client/store";
import type { DomainPack } from "@/lib/content";
import * as I from "@/lib/engine/intent";

const STAGES: I.Stage[] = ["world", "areas", "questions", "meaning", "summary"];
const WORLDS = [
  { domain: "drilling", title: "Energy & Operations", blurb: "Rigs, wells, maintenance, production", Scene: RigScene },
  { domain: "lending", title: "Financial Services", blurb: "Loans, risk, underwriting, compliance", Scene: HouseScene },
  { domain: "sales", title: "B2B Sales & Identity", blurb: "Accounts, pipeline, customers, revenue", Scene: SkylineScene },
] as const;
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
    <div className="mx-auto max-w-3xl">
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
function Frame({ stage, title, intro, children, back, primary }: { stage: I.Stage; title: string; intro?: ReactNode; children: ReactNode; back?: () => void; primary?: ReactNode }) {
  const idx = STAGES.indexOf(stage);
  return (
    <section key={stage} className="animate-stage-in rounded-2xl border border-paper-line bg-paper-card p-5 shadow-sm sm:p-8" aria-labelledby="discover-title">
      <div className="flex items-center gap-3">
        <span className="text-xs font-semibold uppercase tracking-widest text-glow">{idx >= 0 ? `Discover · ${idx + 1} of ${STAGES.length}` : "Next"}</span>
        <ol className="flex items-center" aria-hidden>
          {STAGES.map((s, i) => (
            <li key={s} className="flex items-center">
              {i > 0 && <span className={cx("h-0.5 w-5 sm:w-7", i <= idx || idx < 0 ? "bg-glow" : "bg-stone-200")} />}
              <span className={cx("h-2.5 w-2.5 rounded-full", i <= idx || idx < 0 ? "bg-glow" : "bg-stone-200")} />
            </li>
          ))}
        </ol>
      </div>
      <h1 id="discover-title" className="mt-4 font-serif text-3xl font-semibold leading-tight text-ink sm:text-4xl">{title}</h1>
      {intro && <p className="mt-2 max-w-xl text-ink-soft">{intro}</p>}
      <div className="mt-6">{children}</div>
      {(back || primary) && (
        <div className="mt-8 flex items-center justify-between gap-3">
          {back ? <button onClick={back} className="min-h-[44px] text-sm text-ink-soft hover:text-ink">← Back</button> : <span />}
          {primary}
        </div>
      )}
    </section>
  );
}

const Primary = ({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <Button variant="primary" className="min-h-[44px] px-5" {...p}>{children}</Button>
);

function Check({ on }: { on: boolean }) {
  return (
    <span className={cx("grid h-6 w-6 shrink-0 place-items-center rounded-full border transition-colors duration-150", on ? "border-glow bg-glow text-white" : "border-stone-300 bg-white text-transparent")} aria-hidden>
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
      <div className="grid gap-3 sm:grid-cols-2">
        {WORLDS.map(({ domain, title, blurb, Scene }) => {
          const on = intent?.domain === domain;
          return (
            <button key={domain} onClick={() => choose(domain)} disabled={busy} aria-pressed={on}
              className={cx("group overflow-hidden rounded-xl border bg-white text-left transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:shadow-md disabled:opacity-60", on ? "border-glow ring-2 ring-glow/40" : "border-paper-line")}>
              <div className="relative h-24 sm:h-28">
                <Scene className="h-full w-full" />
                {on && <span className="absolute right-2 top-2"><Check on /></span>}
              </div>
              <div className="p-3">
                <div className="font-semibold">{title}</div>
                <div className="text-sm text-ink-soft">{blurb}</div>
              </div>
            </button>
          );
        })}
        <div className={cx("rounded-xl border bg-paper p-3", other ? "border-glow" : "border-paper-line")}>
          {!other ? (
            <button onClick={() => setOther(true)} className="flex h-full min-h-[150px] w-full flex-col items-center justify-center gap-2 text-center">
              <span className="text-glow"><Icon name="compass" className="h-8 w-8" /></span>
              <span className="font-semibold">Something else</span>
              <span className="text-sm text-ink-soft">Tell us about your business</span>
            </button>
          ) : (
            <form className="flex h-full flex-col gap-2" onSubmit={(e) => (e.preventDefault(), text.trim() && guess())}>
              <label htmlFor="world-other" className="text-sm font-semibold">Tell us about your business</label>
              <textarea id="world-other" value={text} onChange={(e) => setText(e.target.value)} rows={3} autoFocus
                placeholder="e.g. We underwrite mortgages and track pull-through by branch" className="flex-1 rounded-lg border border-paper-line bg-white p-2 text-sm" />
              <Button type="submit" variant="primary" disabled={busy || !text.trim()}>{busy ? "Thinking…" : "Find my world"}</Button>
            </form>
          )}
        </div>
      </div>
      {note && <p className="mt-4 rounded-lg bg-paper px-3 py-2 text-sm text-ink-soft" role="status">{note} <button className="font-medium text-brand underline" onClick={() => choose(DEMO_DOMAIN)}>Use the energy demo</button></p>}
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
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {(pack.subdomains ?? []).map((sd) => {
            const on = chosen.includes(sd.id);
            return (
              <button key={sd.id} type="button" onClick={() => toggle(sd.id)} aria-pressed={on}
                className={cx("relative flex min-h-[104px] flex-col justify-between rounded-xl border p-3 text-left transition-colors duration-150", on ? "border-glow bg-glow-soft" : "border-paper-line bg-white hover:border-stone-300")}>
                <span className={on ? "text-amber-700" : "text-ink-soft"}><Icon name={sd.icon} /></span>
                <span className="mt-3 text-sm font-medium leading-snug">{sd.label}</span>
                {on && <span className="absolute right-2 top-2"><Check on /></span>}
              </button>
            );
          })}
          <label className="flex min-h-[104px] flex-col justify-between rounded-xl border border-paper-line bg-white p-3">
            <span className="text-ink-soft"><Icon name="people" /></span>
            <span className="mt-2 text-sm font-medium">Other</span>
            <input value={other} onChange={(e) => setOther(e.target.value)} placeholder="Type a question" className="mt-1 w-full rounded border border-paper-line px-2 py-1 text-xs" />
          </label>
        </div>
      </fieldset>
    </Frame>
  );
}

// ------------------------------------------------------------------ 3. questions
function Questions({ pack, st, go }: { pack: DomainPack; st: I.IntentState; go: (s: I.Stage) => void }) {
  const { set, me } = useApp();
  const [more, setMore] = useState(false);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const all = I.questionsFor(pack, st);
  const shown = more ? all : all.slice(0, 5);
  const picked = I.confirmedQuestions(pack, st);
  const terms = [...new Set(picked.flatMap((q) => q.terms))].slice(0, 4);
  const add = () => {
    if (!text.trim()) return;
    set({ intent: I.addQuestion(pack, st, text) });
    setText("");
    setAdding(false);
  };
  const next = () => set({ intent: { ...st, stage: I.nextMeaningQuestion(pack, st) ? "meaning" : "summary" } });
  const area = pack.subdomains?.find((x) => x.id === st.subdomains?.[0])?.label.toLowerCase();
  return (
    <Frame stage="questions" title="What would you most like to know?" intro={`When you open your dashboard in the morning${area ? ` for ${area}` : ""}, what do you want answered? Pick a few, or add your own.`}
      back={() => go("areas")} primary={<Primary onClick={next} disabled={!picked.length}>Continue →</Primary>}>
      <ul className="space-y-2">
        {shown.map((q) => {
          const on = I.isSelected(st, q.id);
          return (
            <li key={q.id}>
              <button onClick={() => set({ intent: I.toggleQuestion(pack, st, q.id) })} aria-pressed={on}
                className={cx("flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left text-sm transition-colors duration-150", on ? "border-glow bg-glow-soft" : "border-paper-line bg-white hover:border-stone-300")}>
                <span>{q.text}</span><Check on={on} />
              </button>
            </li>
          );
        })}
        {st.seeds.map((s) => (
          <li key={s}>
            <button onClick={() => set({ intent: I.removeQuestion(pack, st, s) })} aria-pressed aria-label={`${s} (your question, select to remove)`}
              className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border border-glow bg-glow-soft px-4 py-2.5 text-left text-sm">
              <span>{s} <span className="ml-1 text-xs text-ink-faint">your question</span></span><Check on />
            </button>
          </li>
        ))}
        <li>
          {adding ? (
            <form className="flex flex-wrap gap-2 rounded-xl border border-paper-line bg-white p-2" onSubmit={(e) => (e.preventDefault(), add())}>
              <label htmlFor="own-q" className="sr-only">Your question</label>
              <input id="own-q" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your team's question" className="min-w-0 flex-1 rounded-lg px-2 py-1.5 text-sm" />
              <VoiceButton enabled={!!me?.ai?.stt} onText={setText} />
              <Button type="submit" disabled={!text.trim()}>Add</Button>
            </form>
          ) : (
            <button onClick={() => setAdding(true)} className="flex min-h-[48px] w-full items-center gap-2 rounded-xl border border-dashed border-paper-line bg-white px-4 text-sm text-ink-soft hover:text-ink">
              <Icon name="plus" className="h-4 w-4" /> Add your own question
            </button>
          )}
        </li>
      </ul>
      {all.length > 5 && <button onClick={() => setMore((m) => !m)} className="mt-3 text-sm text-brand hover:underline">{more ? "Show fewer" : `Show ${all.length - 5} more`}</button>}
      {terms.length > 0 && (
        <p className="mt-4 text-sm text-ink-soft" role="status">
          These hinge on what your team means by <strong className="text-ink">{terms.join(", ")}</strong>.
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
      intro={<>To give the right answers we need to know how your team uses key terms. {settled === 0 ? "Let's start" : "Next"} with <strong className="text-ink">{amb.term}</strong>.</>}
      back={back} primary={<Primary onClick={next} disabled={!choice}>Continue →</Primary>}>
      <div className="grid gap-4 sm:grid-cols-[1fr_1.1fr]">
        <div className="relative overflow-hidden rounded-xl">
          {pack.domain === "drilling" ? <RigScene className="h-full min-h-[180px] w-full" /> : pack.domain === "lending" ? <HouseScene className="h-full min-h-[180px] w-full" /> : <SkylineScene className="h-full min-h-[180px] w-full" />}
          <p className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/60 to-transparent p-4 font-serif text-lg leading-snug text-white">
            {worded ?? `When your team says ${amb.term}, which do you mean?`}
          </p>
        </div>
        <fieldset>
          <legend className="sr-only">{worded ?? amb.question.replace(/\*/g, "")}</legend>
          <div className="space-y-2">
            {options.map((o) => (
              <label key={o.id} className={cx("flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors duration-150", choice === o.id ? "border-glow bg-glow-soft" : "border-paper-line bg-white hover:border-stone-300")}>
                <input type="radio" name={`meaning-${amb.term}`} value={o.id} checked={choice === o.id} onChange={() => setChoice(o.id)} className="mt-1 accent-[#d97706]" />
                <span><span className="block text-sm font-medium">{o.label}</span><span className="block text-xs text-ink-soft">{o.hint}</span></span>
              </label>
            ))}
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-faint"><Icon name="info" className="h-3.5 w-3.5" /> You can change this later.</p>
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
      <div className="rounded-xl bg-paper p-4">
        <div className="flex items-center gap-3 pb-3">
          {world && <world.Scene className="h-12 w-20 shrink-0 rounded-md" />}
          <div><div className="text-xs text-ink-faint">Domain</div><div className="font-semibold">{world?.title ?? pack.name}</div></div>
        </div>
        <Row icon="chart" label="Focus areas">{(st.subdomains ?? []).map((id) => pack.subdomains?.find((x) => x.id === id)?.label).filter(Boolean).join(", ") || "—"}</Row>
        <Row icon="chat" label="Key questions"><ul className="list-disc pl-4">{qs.map((q) => <li key={q.id}>{q.text}</li>)}</ul></Row>
        {defs.length > 0 && <Row icon="book" label={defs.length === 1 ? "Team definition" : "Team definitions"}>{defs.map((d) => <div key={d.term}><span className="capitalize">{d.term}</span> = {d.label.toLowerCase()}</div>)}</Row>}
        {(st.unresolved ?? []).length > 0 && <Row icon="info" label="Still to settle">{st.unresolved!.join(", ")}: depends on the report; we&apos;ll ask when a question needs it.</Row>}
        <Row icon="people" label="Who's asking (keep the ones that fit)">
          <div className="flex flex-wrap gap-2">
            {personas.map((p) => (
              <label key={p.id} className={cx("inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-full border px-3 text-sm", keep.includes(p.id) ? "border-glow bg-glow-soft" : "border-paper-line bg-white")}>
                <input type="checkbox" checked={keep.includes(p.id)} onChange={(e) => setKeep(e.target.checked ? [...keep, p.id] : keep.filter((x) => x !== p.id))} className="accent-[#d97706]" />
                {p.name}
              </label>
            ))}
            <input aria-label="Add a persona" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="+ add a role" className="min-h-[36px] rounded-full border border-dashed border-paper-line bg-white px-3 text-sm" />
          </div>
        </Row>
      </div>
      <p className="mt-4 font-serif text-lg">{I.closingLine(pack, st)}</p>
      <button onClick={() => setMap((m) => !m)} aria-expanded={map} className="mt-3 text-sm text-brand hover:underline">{map ? "Hide the map" : "See it as a map"}</button>
      {map && <div className="mt-2 rounded-xl border border-paper-line bg-white p-2"><IntentMap {...I.intentMap(pack, st)} /></div>}
      <div className="mt-3"><ErrorNote error={error} /></div>
    </Frame>
  );
}

function Row({ icon, label, children }: { icon: string; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 border-t border-paper-line py-3 first:border-t-0">
      <span className="text-amber-700"><Icon name={icon} /></span>
      <div className="min-w-0 flex-1"><div className="text-xs text-ink-faint">{label}</div><div className="mt-0.5 text-sm">{children}</div></div>
    </div>
  );
}

// ------------------------------------------------------------------ next
function Next({ pack, go }: { pack: DomainPack; go: (s: I.Stage) => void }) {
  const docs = pack.documents.filter((d) => d.kind !== "wiki" && d.kind !== "metrics_yaml").length;
  const stack = [
    { icon: "table", title: `${pack.app_name} data`, sub: pack.tables ?? "tables" },
    { icon: "file", title: "Documents", sub: `${docs} files` },
    { icon: "chat", title: "Wiki", sub: "1 source" },
    { icon: "chart", title: "Metrics", sub: "1 file" },
  ];
  return (
    <Frame stage="next" title="Now let's explore your data" intro="We've learned what you're asking. Next: what your tables, documents and other sources can actually tell us, and what's missing."
      back={() => go("summary")}
      primary={<Link href="/steps/sources" className="inline-flex min-h-[44px] items-center rounded-lg bg-brand px-5 text-sm font-medium text-white hover:bg-[#162c49]">Continue to data sources →</Link>}>
      <p className="mb-4 text-sm text-ink-soft" role="status">
        The next steps run on <strong className="text-ink">{pack.app_name}</strong>&apos;s synthetic data: {pack.summary}. All names and numbers are invented.
      </p>
      <div className="relative mx-auto h-48 max-w-md" aria-hidden>
        {stack.map((c, i) => (
          <div key={c.title} className="animate-stage-in absolute w-40 rounded-xl border border-paper-line bg-white p-3 shadow-md"
            style={{ left: `${8 + i * 18}%`, top: `${36 - i * 8}px`, transform: `rotate(${(i - 1.5) * 5}deg)`, zIndex: 10 - i, animationDelay: `${i * 60}ms` }}>
            <span className="text-brand"><Icon name={c.icon} /></span>
            <div className="mt-2 text-sm font-medium">{c.title}</div>
            <div className="text-xs text-ink-faint">{c.sub}</div>
          </div>
        ))}
      </div>
      <ul className="sr-only">{stack.map((c) => <li key={c.title}>{c.title}: {c.sub}</li>)}</ul>
    </Frame>
  );
}
