"use client";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { useApp, type LastQuery } from "@/lib/client/store";
import { EXAMPLE_QUESTIONS, UNANSWERABLE } from "@/lib/examples";
import { Button, ErrorNote } from "./ui";
import { VoiceButton } from "./VoiceButton";

const PERSONAS = [["", "No persona"], ["ops_manager", "Operations Manager"], ["finance_analyst", "Drilling Cost Analyst"], ["drilling_engineer", "Drilling Engineer"], ["rtoc_analyst", "Real-Time Ops Analyst"]];

export function AskBox({ showUnanswerable }: { showUnanswerable?: boolean }) {
  const { last, persona, set, me, history } = useApp();
  const [q, setQ] = useState(last?.question ?? EXAMPLE_QUESTIONS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const ask = async (question = q) => {
    setQ(question);
    setBusy(true);
    setError(null);
    try {
      const answer = await api<NonNullable<LastQuery["answer"]>>("/api/query", { method: "POST", json: { question, persona: persona || null } });
      set({ last: { question, answer }, history: [question, ...history.filter((h) => h !== question)].slice(0, 20) });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-xl border border-paper-line bg-white p-4">
      <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => (e.preventDefault(), ask())}>
        <label htmlFor="ask" className="sr-only">Question</label>
        <input id="ask" value={q} onChange={(e) => setQ(e.target.value)} className="flex-1 rounded-lg border border-paper-line px-3 py-2" placeholder="Ask a question about Ridgeline's drilling data" />
        <select aria-label="Persona" value={persona ?? ""} onChange={(e) => set({ persona: e.target.value || null })} className="rounded-lg border border-paper-line px-2 py-2 text-sm">
          {PERSONAS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <Button type="submit" variant="primary" disabled={busy || q.trim().length < 3}>{busy ? "Thinking…" : "Ask"}</Button>
        <VoiceButton enabled={!!me?.ai?.stt} onText={(t) => setQ(t)} />
      </form>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {EXAMPLE_QUESTIONS.map((e) => <button key={e} onClick={() => ask(e)} className="rounded-full bg-paper px-2.5 py-1 text-xs text-ink-soft hover:bg-brand-soft hover:text-brand">{e}</button>)}
        {showUnanswerable && UNANSWERABLE.map((e) => <button key={e} onClick={() => ask(e)} className="rounded-full bg-red-50 px-2.5 py-1 text-xs text-bad hover:bg-red-100">{e}</button>)}
      </div>
      <ErrorNote error={error} />
    </div>
  );
}
