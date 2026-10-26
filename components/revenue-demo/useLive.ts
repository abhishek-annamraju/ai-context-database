"use client";
/** Live AI (only when a key is configured): the same answer reworded server-side, with the same lines and citations. */
import { useEffect, useState } from "react";
import type { Answer } from "@/lib/demos/revenue/answer";
import type { LearnedRule } from "@/lib/demos/revenue/glossary";
import type { Role } from "@/lib/demos/revenue/roles";

export type LiveRequest = { kind: "skill" | "question" | "typed"; id: string; text?: string; role: Role; rules: LearnedRule[] };

export function useLive(on: boolean, req: LiveRequest | null, offline: Answer) {
  const [live, setLive] = useState<{ key: string; a: Answer } | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const key = req ? JSON.stringify(req) : "";
  useEffect(() => {
    if (!on || !req) return;
    let gone = false;
    setState("busy");
    fetch("/api/revenue-demo/live", { method: "POST", headers: { "content-type": "application/json" }, body: key })
      .then(async (r) => { if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Live AI failed"); return r.json(); })
      .then((a: Answer) => { if (!gone) { setLive({ key, a }); setState("idle"); } })
      .catch(() => { if (!gone) setState("error"); });
    return () => { gone = true; };
  }, [on, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { answer: on && live?.key === key ? live.a : offline, state: on ? state : "idle" as const };
}
