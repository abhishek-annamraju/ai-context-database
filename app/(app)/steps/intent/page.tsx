"use client";
import { StepFooter } from "@/components/StepFooter";
import { useEffect, useMemo, useState } from "react";
import { IntentMap } from "@/components/IntentMap";
import { SwipeCard } from "@/components/SwipeCard";
import { VoiceButton } from "@/components/VoiceButton";
import { Badge, Button, Card, ErrorNote, PageHeader, Progress, Spinner } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useApp } from "@/lib/client/store";
import * as I from "@/lib/engine/intent";

const SAMPLE = "How much downtime did each rig have last month?\nWhat is our cost per foot by well?\nWhich wells are drilling right now?";

export default function IntentPage() {
  const { intent, ranking, set, loadPack, packs, me, hydrated } = useApp();
  const pack = intent ? packs[intent.domain] : undefined;
  const [text, setText] = useState(SAMPLE);
  const [mode, setMode] = useState<"paste" | "source">("paste");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [edit, setEdit] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [newPersona, setNewPersona] = useState("");

  useEffect(() => {
    if (intent && !pack) loadPack(intent.domain).catch(setError);
  }, [intent, pack, loadPack]);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const seeds = mode === "paste" ? text.split("\n").map((l) => l.trim()).filter(Boolean) : [];
      const { ranking } = await api<{ ranking: { domain: string; score: number }[] }>("/api/intent/guess", { method: "POST", json: { texts: seeds, useSource: mode === "source" } });
      const p = await loadPack(ranking[0].domain);
      set({ intent: I.initIntent(p, seeds), ranking });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const amb = pack && intent ? I.nextAmbiguity(pack, intent) : null;
  // Let Claude word the ambiguity question in the team's language (pack wording offline).
  useEffect(() => {
    if (!amb || !intent || !me?.ai?.llm || intent.rephrased?.[amb.term]) return;
    api<{ question: string }>("/api/intent/rephrase", { method: "POST", json: { domain: intent.domain, term: amb.term, seeds: intent.seeds } })
      .then((r) => r.question && set({ intent: { ...intent, rephrased: { ...(intent.rephrased ?? {}), [amb.term]: r.question } } }))
      .catch(() => {});
  }, [amb?.term]); // eslint-disable-line react-hooks/exhaustive-deps

  const map = useMemo(() => (pack && intent ? I.intentMap(pack, intent) : null), [pack, intent]);

  if (!hydrated) return <Spinner />;

  if (!intent) {
    return (
      <>
        <PageHeader step={1} title="Teach me what you need" intro="Start with something real, not a form: three questions your team actually asks." todo="Paste or say three questions, then press Start." />
        <Card className="max-w-2xl">
          <div className="mb-4 flex gap-1 rounded-lg bg-paper p-1 text-sm" role="tablist">
            <button role="tab" aria-selected={mode === "paste"} onClick={() => setMode("paste")} className={`flex-1 rounded-md py-1.5 ${mode === "paste" ? "bg-white shadow-sm" : "text-ink-soft"}`}>Paste questions</button>
            <button role="tab" aria-selected={mode === "source"} onClick={() => setMode("source")} className={`flex-1 rounded-md py-1.5 ${mode === "source" ? "bg-white shadow-sm" : "text-ink-soft"}`}>Connect a source</button>
          </div>
          {mode === "paste" ? (
            <>
              <label htmlFor="seeds" className="text-sm text-ink-soft">One question per line</label>
              <textarea id="seeds" value={text} onChange={(e) => setText(e.target.value)} rows={5} className="mt-1 w-full rounded-lg border border-paper-line p-3 text-sm" />
              <div className="mt-2"><VoiceButton enabled={!!me?.ai?.stt} onText={(t) => setText((x) => (x.trim() ? `${x.trim()}\n${t}` : t))} /></div>
            </>
          ) : (
            <p className="rounded-lg bg-paper p-4 text-sm text-ink-soft">🔌 <strong>Ridgeline Postgres</strong> (connected via MCP). I&apos;ll use its table names, columns and values as the starting signal.</p>
          )}
          <ErrorNote error={error} />
          <div className="mt-4 flex justify-end"><Button variant="primary" onClick={start} disabled={busy || (mode === "paste" && !text.trim())}>{busy ? "Reading…" : "Start"}</Button></div>
        </Card>
        <StepFooter slug="intent" hint="Save the intent profile to finish this step." />
      </>
    );
  }
  if (!pack) return <Spinner label="Loading domain pack" />;

  const card = I.deck(pack, intent)[0];
  const swiped = Object.keys(intent.swipes).length;
  const ready = I.readiness(pack, intent);
  const personas = I.suggestedPersonas(pack, intent).slice(0, 3);
  const accepted = I.acceptedPersonas(pack, intent);
  const doSwipe = (v: I.Verdict) => {
    if (!card) return;
    set({ intent: I.swipe(pack, intent, card.id, v, v === "sort_of" ? edit : undefined) });
    setEdit("");
  };
  const save = async () => {
    const r = await api<{ queued: number; pinned: number }>("/api/intent/profile", { method: "POST", json: { state: intent } });
    setSaved(`Saved intent_profile.json · ${r.queued} questions queued for the eval set · ${r.pinned} team definitions pinned as fragments`);
  };

  return (
    <>
      <PageHeader step={1} title="Teach me what you need" intro={<span className="font-medium text-ink">{I.firstGuessLine(pack)}</span>} todo="Swipe the cards, answer the meaning question, accept a persona, then save.">
        <Button variant="ghost" onClick={() => (set({ intent: null }), setSaved(null))}>Start over</Button>
      </PageHeader>
      {ranking.length > 1 && (
        <div className="-mt-3 mb-5 flex flex-wrap items-center gap-2 text-xs text-ink-soft">
          Domain guess: {ranking.map((r) => <Badge key={r.domain} tone={r.domain === pack.domain ? "brand" : "neutral"}>{r.domain} {Math.round(r.score * 100)}%</Badge>)}
          {ranking.filter((r) => r.domain !== pack.domain).map((r) => (
            <button key={r.domain} className="underline" onClick={async () => { const p = await loadPack(r.domain); set({ intent: I.initIntent(p, intent.seeds) }); }}>switch to {r.domain}</button>
          ))}
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-5">
          <Progress value={ready} label="Readiness" tone="glow" />
          <Card title="Swipe deck" action={<span className="text-xs text-ink-faint">{Math.min(swiped + 1, I.DECK_SIZE)} / {I.DECK_SIZE}</span>}>
            {card ? (
              <>
                <SwipeCard key={card.id} autoFocus={swiped > 0} text={card.text} meta={`Asked by ${card.personas.map((p) => pack.personas.find((x) => x.id === p)?.name).join(", ")}`} onVerdict={doSwipe} />
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="danger" onClick={() => doSwipe("no")}>← Not us</Button>
                  <Button onClick={() => doSwipe("sort_of")}>↑ Sort of</Button>
                  <Button variant="ok" onClick={() => doSwipe("yes")}>Yes →</Button>
                </div>
                <label className="mt-3 block text-xs text-ink-soft">Sort of? Say how your team would ask it:
                  <input value={edit} onChange={(e) => setEdit(e.target.value)} placeholder="e.g. Downtime by rig per week" className="mt-1 w-full rounded-lg border border-paper-line px-3 py-1.5 text-sm" />
                </label>
              </>
            ) : <p className="text-sm text-ink-soft">Deck done. {swiped} cards swiped.</p>}
          </Card>
          {amb && swiped >= 2 && (
            <Card title="Same word, different meaning">
              <p className="mb-3 text-ink">{amb.question.replace(/\*/g, "")}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {amb.options.map((o) => (
                  <button key={o.id} onClick={() => set({ intent: I.pin(pack, intent, amb.term, o.id) })} className="rounded-xl border border-paper-line bg-white p-3 text-left hover:border-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
                    <div className="font-medium">{o.label}</div>
                    <div className="mt-1 text-xs text-ink-soft">{o.definition}</div>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-ink-faint">Your pick is pinned as the team definition and becomes a fragment when you save.</p>
            </Card>
          )}
          {(personas.length > 0 || accepted.length > 0) && (
            <Card title="Personas">
              {I.personaLine(pack, intent) && <p className="mb-3 italic text-ink-soft">{I.personaLine(pack, intent)}</p>}
              <ul className="space-y-2">
                {personas.map((p) => (
                  <li key={p.id} className="flex items-start justify-between gap-3">
                    <div><div className="font-medium">{p.name}</div><div className="text-xs text-ink-soft">{p.description}</div></div>
                    <div className="flex shrink-0 gap-1">
                      <Button variant="ok" onClick={() => set({ intent: I.decidePersona(intent, p.id, "accepted") })}>Accept</Button>
                      <Button variant="ghost" onClick={() => set({ intent: I.decidePersona(intent, p.id, "rejected") })}>Reject</Button>
                    </div>
                  </li>
                ))}
              </ul>
              {accepted.length > 0 && <div className="mt-3 flex flex-wrap gap-1">{accepted.map((p) => <Badge key={p.id} tone="ok">{p.name}</Badge>)}</div>}
              {accepted.length >= 2 && (
                <div className="mt-3 text-xs text-ink-soft">Merge: {accepted.slice(1).map((p) => (
                  <button key={p.id} className="mr-2 underline" onClick={() => set({ intent: I.mergePersonas(intent, accepted[0].id, p.id) })}>{p.name} → {accepted[0].name}</button>
                ))}</div>
              )}
              <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (newPersona.trim()) set({ intent: I.addPersona(intent, newPersona.trim()) }); setNewPersona(""); }}>
                <input aria-label="Add a persona" value={newPersona} onChange={(e) => setNewPersona(e.target.value)} placeholder="Add a persona" className="flex-1 rounded-lg border border-paper-line px-3 py-1.5 text-sm" />
                <Button type="submit">Add</Button>
              </form>
            </Card>
          )}
        </div>
        <Card title="Intent map" className="h-fit lg:sticky lg:top-6">
          {map && <IntentMap nodes={map.nodes} edges={map.edges} />}
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-ink-soft">
            <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-ok" />confirmed</span>
            <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-glow" />suggested</span>
            <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-stone-400" />pending</span>
            <span className="opacity-50">faded = rejected</span>
          </div>
        </Card>
      </div>
      <Card className="mt-6">
        <p className="font-serif text-lg text-ink">{I.closingLine(pack, intent)}</p>
        <div className="mt-4 grid gap-4 text-sm md:grid-cols-3">
          <div><div className="mb-1 font-medium">Personas</div>{accepted.length ? accepted.map((p) => <div key={p.id}>{p.name}</div>) : <span className="text-ink-faint">none yet</span>}</div>
          <div><div className="mb-1 font-medium">Confirmed questions</div><ul className="list-disc pl-4">{I.confirmedQuestions(pack, intent).map((q) => <li key={q.id}>{q.text}</li>)}</ul></div>
          <div><div className="mb-1 font-medium">Pinned definitions</div>{I.pinnedDefinitions(pack, intent).map((d) => <div key={d.term}><em>{d.term}</em>: {d.definition}</div>)}{!Object.keys(intent.pinned).length && <span className="text-ink-faint">none yet</span>}</div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={save}>Save intent profile</Button>
          {saved && <span className="text-sm text-ok">{saved}</span>}
        </div>
        <details className="mt-3 text-xs"><summary className="cursor-pointer text-ink-soft">intent_profile.json</summary><pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-paper p-3">{JSON.stringify(I.profile(pack, intent), null, 2)}</pre></details>
      </Card>
      <StepFooter slug="intent" hint="Save the intent profile to finish this step." />
    </>
  );
}
