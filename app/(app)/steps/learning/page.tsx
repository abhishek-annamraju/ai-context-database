"use client";
import { NeedsContext, StepFooter } from "@/components/StepFooter";
import Link from "next/link";
import { useState } from "react";
import { AskBox } from "@/components/AskBox";
import { Badge, Button, Card, Code, ErrorNote, PageHeader, Spinner, Stat } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useApp, type LastQuery } from "@/lib/client/store";
import { useApi } from "@/lib/client/useApi";
import type { Proposal, Variant } from "@/lib/engine/learn";
import type { LadderResult } from "@/lib/engine/ladder";
import { Icon } from "@/components/Icon";

interface FeedbackRes { kind: string; links?: number; hint?: unknown; variants?: (Variant & { rowCount: number })[]; proposal?: Proposal }
interface Acc { accuracy: number; correct: number; total: number; wrong: string[] }

export default function LearningPage() {
  const { last, set, persona } = useApp();
  const a = last?.answer;
  const [hint, setHint] = useState("");
  const [res, setRes] = useState<FeedbackRes | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [approved, setApproved] = useState<string | null>(null);
  const { data: ladder } = useApi<{ ladder: LadderResult | null }>("/api/ladder");
  const [before, setBefore] = useState<Acc | null>(null);
  const [after, setAfter] = useState<Acc | null>(null);
  const [measuring, setMeasuring] = useState(false);

  const send = async (verdict: "up" | "down") => {
    if (!a) return;
    setBusy(true);
    setError(null);
    setRes(null);
    setApproved(null);
    try {
      setRes(await api<FeedbackRes>("/api/feedback", { method: "POST", json: { kind: "answer", queryId: a.queryId, verdict, hint: verdict === "down" && hint.trim() ? hint.trim() : undefined } }));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const approve = async () => {
    if (!res?.proposal) return;
    await api("/api/feedback", { method: "POST", json: { kind: "approve", proposal: res.proposal } });
    setApproved(res.proposal.fragment?.title ?? "approved");
    const answer = await api<NonNullable<LastQuery["answer"]>>("/api/query", { method: "POST", json: { question: last!.question, persona } });
    set({ last: { question: last!.question, answer } });
  };
  const measure = async (which: "before" | "after") => {
    setMeasuring(true);
    try {
      const r = await api<Acc>("/api/feedback");
      (which === "before" ? setBefore : setAfter)(r);
    } finally {
      setMeasuring(false);
    }
  };
  const exp = ladder?.ladder?.learningExperiment;

  return (
    <>
      <PageHeader step={8} title="Feedback & human-in-the-loop learning" intro="A thumbs-down with a hint becomes a candidate rule: variants are tried, the one that matches is proposed, you approve it." todo="Rate the last answer. If it's wrong, add a hint like “should be 8 rows”." />
      <NeedsContext />
      <AskBox />
      {a && (
        <Card className="mt-5" title={<>Last answer: <span className="font-sans text-base font-normal">{a.status === "abstained" ? "abstained" : a.summary}</span></>}>
          <p className="text-sm text-ink-soft">{last?.question}</p>
          {a.sql && <div className="mt-2"><Code>{a.sql}</Code></div>}
          <div className="mt-4 flex flex-wrap items-end gap-2">
            <Button variant="ok" disabled={busy} onClick={() => send("up")}><Icon name="thumbUp" className="h-4 w-4" /> Right</Button>
            <label className="flex-1 text-sm"><span className="text-ink-soft">Hint for a wrong answer</span>
              <input value={hint} onChange={(e) => setHint(e.target.value)} placeholder="should be about 12 rows / range 150–300 / about 4,512" className="mt-1 w-full rounded-lg border border-paper-line px-3 py-2" />
            </label>
            <Button variant="danger" disabled={busy} onClick={() => send("down")}><Icon name="thumbDown" className="h-4 w-4" /> Wrong</Button>
          </div>
          <ErrorNote error={error} />
          {busy && <div className="mt-3"><Spinner label="Trying variants" /></div>}
          {res?.kind === "strengthened" && <p className="mt-3 text-sm text-ok">Thanks — links between the {res.links ? "fragments used" : "fragment used"} got thicker{res.links ? ` (${res.links} co-used links)` : ""}.</p>}
          {res?.kind === "weakened" && <p className="mt-3 text-sm text-ink-soft">Links used in this answer got thinner. Add a hint so I can search for a better variant.</p>}
          {res?.variants && (
            <div className="mt-4">
              <div className="mb-2 font-medium">Variants tried</div>
              <div className="space-y-2">
                {res.variants.map((v, i) => (
                  <details key={i} className={`rounded-lg border p-3 ${v.matches ? "border-ok/40 bg-ok-soft" : "border-paper-line"}`}>
                    <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
                      {v.matches ? <Badge tone="ok">matches hint</Badge> : <Badge>{Number.isFinite(v.distance) ? `off by ${Math.round((v.distance ?? 0) * 100)}%` : "no match"}</Badge>}
                      <span>{v.label}</span><span className="text-ink-faint">· {v.rowCount} rows</span>
                    </summary>
                    <div className="mt-2"><Code>{v.sql}</Code></div>
                  </details>
                ))}
              </div>
            </div>
          )}
          {res?.proposal && (
            <div className="mt-4 rounded-xl border border-paper-line bg-paper p-4">
              <div className="flex items-center gap-2"><Badge tone={res.proposal.kind === "none" ? "neutral" : res.proposal.kind === "branch" ? "glow" : "brand"}>{res.proposal.kind.replace("_", " ")}</Badge><span className="font-medium">{res.proposal.fragment?.title ?? "No change proposed"}</span></div>
              <p className="mt-1 text-sm text-ink-soft">{res.proposal.explanation}</p>
              {res.proposal.fragment && <p className="mt-1 text-sm">{res.proposal.fragment.lean_text}</p>}
              {res.proposal.fragment && !approved && (
                <div className="mt-3 flex gap-2"><Button variant="primary" onClick={approve}>Approve & re-ask</Button><Button variant="ghost" onClick={() => setRes(null)}>Reject</Button></div>
              )}
              {approved && <p className="mt-3 text-sm text-ok">Approved “{approved}”. Re-asked: {last?.answer?.status === "abstained" ? "still abstains" : last?.answer?.summary}.</p>}
            </div>
          )}
        </Card>
      )}
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Card title="Your workspace on the eval set">
          <p className="text-sm text-ink-soft">Measure before and after your corrections (execution-based, {before?.total ?? 51} answerable questions).</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Stat label="Before" value={before ? `${before.correct}/${before.total}` : "—"} />
            <Stat label="After" value={after ? `${after.correct}/${after.total}` : "—"} />
          </div>
          <div className="mt-3 flex gap-2">
            <Button disabled={measuring} onClick={() => measure("before")}>Measure “before”</Button>
            <Button disabled={measuring} onClick={() => measure("after")}>Measure “after”</Button>
          </div>
          {measuring && <div className="mt-2"><Spinner label="Running 56 questions" /></div>}
        </Card>
        <Card title="Accuracy before vs after 10 corrections">
          {exp ? (
            <>
              <p className="text-sm text-ink-soft">Starting from a thin context ({exp.from}), each wrong answer gets the hint a person would give.</p>
              <div className="mt-3 grid grid-cols-2 gap-3"><Stat label="Before" value={`${exp.before}/${exp.total}`} /><Stat label="After 10 corrections" value={`${exp.after}/${exp.total}`} /></div>
              <ul className="mt-3 space-y-1 text-xs">{exp.corrections.map((c, i) => <li key={i} className="flex items-start gap-1.5"><span className={c.fixed ? "text-ok" : "text-bad"}><Icon name={c.fixed ? "check" : "x"} className="h-4 w-4" /><span className="sr-only">{c.fixed ? "fixed" : "not fixed"}</span></span> <span><span className="text-ink-soft">{c.kind.replace("_", " ")}</span> · {c.question} <span className="text-ink-faint">({c.hint})</span></span></li>)}</ul>
            </>
          ) : <p className="text-sm text-ink-soft">Compute the ladder in <Link href="/steps/memory" className="text-brand underline">Step 9</Link> to see this experiment.</p>}
        </Card>
      </div>
      <StepFooter slug="learning" hint="Rate an answer to finish this step." />
    </>
  );
}
