"use client";
import { ModelChecks } from "@/components/model/StepPanels";
import { ModelBanner } from "@/components/ModelBanner";
import { StepFooter } from "@/components/StepFooter";
import { HBar } from "@/components/Charts";
import { Badge, Card, Code, ErrorNote, PageHeader, Spinner, Stat } from "@/components/ui";
import { useApi } from "@/lib/client/useApi";
import type { Issue } from "@/lib/engine/messiness";
import { color as C } from "@/lib/theme";

const TONE = { high: "bad", medium: "warn", low: "neutral" } as const;

export default function MessinessPage() {
  const { data, error } = useApi<{ issues: Issue[] }>("/api/messiness");
  const issues = data?.issues ?? [];
  const byCheck = Object.entries(issues.reduce<Record<string, number>>((m, i) => ((m[i.check] = (m[i.check] ?? 0) + 1), m), {}));
  return (
    <>
      <PageHeader step={4} title="Messiness report" intro="What's wrong in the raw sources before any of it becomes context. The checks are generic: they don't know where the problems were planted." todo="Skim the high-severity issues; Step 5 will turn the explanations into context." />
      <ModelBanner />
      <ModelChecks />
      <ErrorNote error={error} />
      {!data ? <Spinner label="Scanning tables and documents" /> : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label="Issues" value={issues.length} />
            {(["high", "medium", "low"] as const).map((s) => <Stat key={s} label={s} value={issues.filter((i) => i.severity === s).length} />)}
          </div>
          <Card className="mt-5" title="By type"><HBar data={byCheck.map(([label, value]) => ({ label: label.replace("_", " "), value, color: issues.find((i) => i.check === label)?.severity === "high" ? C.bad.DEFAULT : C.warn.DEFAULT }))} /></Card>
          <div className="mt-5 space-y-2">
            {issues.map((i, k) => (
              <details key={k} className="rounded-xl border border-paper-line bg-white p-4">
                <summary className="flex cursor-pointer flex-wrap items-center gap-2">
                  <Badge tone={TONE[i.severity]}>{i.severity}</Badge>
                  <span className="font-medium">{i.check.replace("_", " ")}</span>
                  <span className="text-sm text-ink-soft">· {i.source}</span>
                  <span className="w-full text-sm text-ink sm:w-auto sm:flex-1">{i.message}</span>
                </summary>
                <div className="mt-3 space-y-2">
                  {i.check === "term_clash" && i.details ? (
                    <div className="grid gap-3 md:grid-cols-2">
                      {(["excludes", "includes"] as const).map((k2) => {
                        const d = i.details![k2] as { doc: string; text: string };
                        return <blockquote key={k2} className="rounded-lg border-l-4 border-glow bg-paper p-3 text-sm"><div className="mb-1 text-xs font-semibold uppercase text-ink-faint">{d.doc} {k2}</div>{d.text}</blockquote>;
                      })}
                    </div>
                  ) : null}
                  {i.evidence_sql && <Code>{i.evidence_sql}</Code>}
                </div>
              </details>
            ))}
          </div>
        </>
      )}
      <StepFooter slug="messiness" />
    </>
  );
}
