"use client";
import { ModelUsed } from "@/components/model/StepPanels";
import Link from "next/link";
import { AskBox } from "@/components/AskBox";
import { Badge, Button, Card, Code, DataTable, SubHeader } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useApp, type LastQuery } from "@/lib/client/store";
import { Icon } from "@/components/Icon";

export function AnswerPanel() {
  const { last, set, persona, history } = useApp();
  const a = last?.answer;
  const reask = async (question: string, as: string | null = persona) => {
    const answer = await api<NonNullable<LastQuery["answer"]>>("/api/query", { method: "POST", json: { question, persona: as } });
    set({ last: { question, answer }, persona: as, history: [question, ...history.filter((h) => h !== question)].slice(0, 20) });
  };
  const SCOPE_PERSONA: Record<string, string> = { finance: "finance_analyst", ops: "ops_manager" };
  return (
    <>
      <SubHeader title="Answer, checks & “I don't know”" intro="SQL from the lit fragments, run read-only and checked, or an honest “I don't know” when the context is thin or conflicting." todo="Ask a question, then try one of the red ones the data can't answer." />
      <AskBox showUnanswerable />
      {a && (
        <div className="mt-5 grid gap-5 lg:grid-cols-[1.3fr_1fr]">
          <div className="space-y-5">
            {a.status === "abstained" ? (
              <Card className="border-warn/40 bg-warn-soft">
                <div className="font-serif text-xl text-warn">Not enough context.</div>
                <p className="mt-1 text-warn">{a.abstain?.reason}</p>
                {a.abstain?.conflict ? (
                  <div className="mt-3">
                    <div className="text-sm font-medium text-warn">Did you mean</div>
                    <div className="mt-1 flex flex-wrap gap-2">{a.abstain.conflict.options.map((o) => (
                      <Button key={o.id} onClick={() => reask(last!.question, SCOPE_PERSONA[o.scope ?? ""] ?? o.scope)}>{o.label}</Button>
                    ))}</div>
                  </div>
                ) : !!a.abstain?.did_you_mean.length && (
                  <div className="mt-3">
                    <div className="text-sm font-medium text-warn">Did you mean</div>
                    <div className="mt-1 flex flex-wrap gap-2">{a.abstain.did_you_mean.map((d) => <Button key={d} onClick={() => reask(d)}>{d}</Button>)}</div>
                  </div>
                )}
                {a.abstain?.conflict && <p className="mt-3 text-sm text-warn">Resolve the conflict in <Link href="/steps/messiness?tab=health" className="underline">Step 5</Link> or pick a persona to answer for a team.</p>}
              </Card>
            ) : (
              <Card title={<span className="flex items-center gap-2">{a.summary} <Badge tone="brand">{a.engine === "llm" ? "Claude" : "semantic compiler"}</Badge></span>}>
                {a.rows.length > 0 && <DataTable columns={a.columns} rows={a.rows} max={30} />}
                {a.error && <p className="mt-2 text-sm text-bad">{a.error}</p>}
              </Card>
            )}
            {a.sql && <Card title="Generated SQL"><Code>{a.sql}</Code></Card>}
          </div>
          <div className="space-y-5">
            <Card title="Checks">
              {a.checks.length ? (
                <ul className="space-y-2 text-sm">{a.checks.map((c) => (
                  <li key={c.name} className="flex items-start gap-2"><span className={c.ok ? "text-ok" : "text-warn"}><Icon name={c.ok ? "check" : "warn"} className="h-5 w-5" /><span className="sr-only">{c.ok ? "passed: " : "warning: "}</span></span><span><span className="font-medium">{c.name}</span><span className="block text-ink-soft">{c.detail}</span></span></li>
                ))}</ul>
              ) : <p className="text-sm text-ink-soft">No query was run.</p>}
            </Card>
            <Card title="What it relied on">
              <ul className="space-y-1 text-sm">
                {a.used.map((id) => <li key={id}>• {a.lit.find((l) => l.id === id)?.title ?? id}</li>)}
                {!a.used.length && <li className="text-ink-soft">Schema only — no business context applied.</li>}
              </ul>
              <ModelUsed items={(a as typeof a & { modelUsed?: { id: string; name: string }[] }).modelUsed} />
              {a.assumptions.length > 0 && <div className="mt-3 rounded-lg bg-paper p-3 text-sm"><div className="font-medium">Assumptions</div>{a.assumptions.map((s) => <div key={s} className="text-ink-soft">– {s}</div>)}</div>}
              <p className="mt-3 text-sm"><Link href="/steps/learn?tab=feedback" className="text-brand hover:underline">Wrong? Correct it in Step 7 →</Link></p>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
