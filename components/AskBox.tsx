"use client";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { useApp, type LastQuery } from "@/lib/client/store";
import { EXAMPLE_QUESTIONS, PERSONAS, UNANSWERABLE } from "@/lib/examples";
import { Button, ErrorNote } from "./ui";
import { VoiceButton } from "./VoiceButton";

export function AskBox({ showUnanswerable }: { showUnanswerable?: boolean }) {
  const { last, persona, set, me, history, progress } = useApp();
  // Examples and personas follow the industry the workspace runs on (drilling until Step 1 says otherwise).
  const ui = progress?.ui;
  const examples = ui?.examples ?? EXAMPLE_QUESTIONS;
  const unanswerable = ui?.unanswerable ?? UNANSWERABLE;
  const personas: [string, string][] = [["", "No persona"], ...(ui?.personas ?? PERSONAS)];
  const [typed, setQ] = useState<string | null>(last?.question ?? null);
  const q = typed ?? examples[0];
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
        <input id="ask" value={q} onChange={(e) => setQ(e.target.value)} className="min-h-[40px] flex-1 rounded-xl border border-paper-line bg-paper-card px-3 py-2" placeholder={ui?.placeholder ?? "Ask a question about Ridgeline's drilling data"} />
        <select aria-label="Persona" value={persona ?? ""} onChange={(e) => set({ persona: e.target.value || null })} className="min-h-[40px] rounded-xl border border-paper-line bg-paper-card px-2 py-2 text-sm">
          {personas.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <Button type="submit" variant="primary" disabled={busy || q.trim().length < 3}>{busy ? "Thinking…" : "Ask"}</Button>
        <VoiceButton enabled={!!me?.ai?.stt} onText={(t) => setQ(t)} />
      </form>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {examples.map((e) => <button key={e} onClick={() => ask(e)} className="rounded-full bg-paper px-2.5 py-1 text-xs text-ink-soft hover:bg-brand-soft hover:text-brand">{e}</button>)}
        {showUnanswerable && unanswerable.map((e) => <button key={e} onClick={() => ask(e)} className="rounded-full bg-bad-soft px-2.5 py-1 text-xs text-bad hover:bg-bad-soft">{e}</button>)}
      </div>
      <ErrorNote error={error} />
    </div>
  );
}
