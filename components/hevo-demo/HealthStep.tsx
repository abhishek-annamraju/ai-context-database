"use client";
/** Step 5: trust badges per metric, the Monday incident explained, its blast radius, the smallest fix, and readiness per role. */
import { cx, reveal, useSceneTime } from "@/components/demo-player/clock";
import type { Model } from "@/lib/demos/hevo/model";
import { STEP_SCENES, type HSceneId } from "@/lib/demos/hevo/script";
import { num, when } from "@/lib/demos/hevo/types";
import { Chip, FILL, Head, HevoAdds, Panel, SCREEN, T, TrustBadge } from "./Parts";

const HERO = ["Sales Rep", "CFO", "Head of Growth"];

export function HealthStep({ scene, m }: { scene: HSceneId; m: Model }) {
  const at = useSceneTime(STEP_SCENES[5], scene);
  const a = at("h-badges"), b = at("h-incident"), c = at("h-blast"), d = at("h-fix"), e = at("h-roles");
  const inc = m.health.incident, fix = inc.fix;
  const hero = HERO.map((r) => m.health.readiness.find((x) => x.role === r)!);
  const rest = m.health.readiness.filter((x) => !HERO.includes(x.role));
  return (
    <div className={SCREEN}>
      <Head n={5} sub={<>Checked at {when(m.health.asOf)}. An answer is only as good as the data behind it right now, and the pipeline layer sees that first.</>} />
      <Panel title="Trust badge per metric" x={a} cue="badges">
        <ul className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
          {m.health.trust.map((t, k) => (
            <li key={t.metric.id} style={reveal(a, k * 200)} className={cx("rounded-xl border px-2 py-1.5 text-[11px]", t.status === "not-ready" ? "border-bad/40 bg-bad-soft/40" : "border-paper-line bg-white")}>
              <p className="flex items-center justify-between gap-1"><b className="text-sm text-ink">{t.metric.name}</b><TrustBadge s={t.status} label={t.status === "warning" ? "Warning" : undefined} /></p>
              <ul className="mt-0.5 grid grid-cols-2 gap-x-2 text-ink">
                {t.checks.map((ch) => <li key={ch.name} className="truncate" title={`${ch.name}: ${ch.value}`}><span aria-hidden className={ch.ok === true ? "text-tint-teal-ink" : ch.ok === "warn" ? "text-tint-amber-ink" : "text-bad"}>{ch.ok === true ? "✓" : ch.ok === "warn" ? "▲" : "✗"}</span> {ch.name}<span className="sr-only">: {ch.value}</span></li>)}
              </ul>
            </li>
          ))}
        </ul>
      </Panel>
      <div className={cx("grid gap-2 lg:grid-cols-[1.2fr_1fr]", FILL)}>
        <Panel title={<>The Monday incident <Chip tone="rose">critical</Chip></>} x={b} cue="incident" className="min-h-0">
          <p className="text-xs text-ink"><b>{inc.connector.name}</b>: the <T k="replication slot" /> fell behind at {inc.entry.ts.slice(11)}. <b>subscriptions</b> is <b>{inc.staleHours} hours stale</b>, so <b>revenue is not ready</b>.</p>
          <ol className="mt-1 space-y-0.5 text-[11px] text-ink">{inc.steps.map((s, k) => <li key={s} style={reveal(b, 300 + k * 350)} className="flex gap-1.5"><span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-paper-peri text-[10px] font-bold">{k + 1}</span><span>{s}</span></li>)}</ol>
          <div className="mt-1.5" data-cue="blast" style={reveal(c === -Infinity ? -Infinity : Infinity, 0)}>
            <p className="text-[10px] font-bold uppercase tracking-wider text-ink-soft"><T k="blast radius" /></p>
            <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px]">
              <Chip tone="rose">Postgres · subscriptions</Chip><span aria-hidden>→</span>
              {inc.blast.map((n, k) => <span key={n.id} className="flex items-center gap-1" style={reveal(c, k * 250)}><Chip tone={n.kind === "model" ? "violet" : n.kind === "dashboard" ? "amber" : "cyan"}>{n.name}</Chip></span>)}
            </p>
          </div>
        </Panel>
        <div className="grid min-h-0 gap-2">
          <Panel title="The smallest fix" x={d} cue="fix">
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <div className="rounded-lg border-2 border-ok/50 bg-ok-soft/40 px-2 py-1"><b className="text-tint-teal-ink">Re-sync one table</b><p className="text-ink">{fix.table}: {num(fix.events)} events</p><p className="text-ink">≈ ${fix.cost.toFixed(2)}</p></div>
              <div className="rounded-lg border border-paper-line bg-paper px-2 py-1"><b className="text-ink">Full reload</b><p className="text-ink-soft">{num(fix.fullEvents)} events</p><p className="text-ink-soft">≈ ${fix.fullCost.toFixed(0)}</p></div>
            </div>
            <p className="mt-1 text-[10.5px] text-ink-soft">{m.company.costNote}</p>
          </Panel>
          <Panel title="Readiness per role" x={e} cue="roles">
            <ul className="space-y-1 text-[11px]">
              {hero.map((r) => <li key={r.role} className="flex flex-wrap items-center gap-1.5"><b className="w-28 text-ink">{r.role}</b><TrustBadge s={r.status} label={r.status === "not-ready" ? `Not ready (${r.issues.length} issue)` : undefined} /><span className="min-w-0 flex-1 truncate text-ink-soft" title={r.issues.map((i) => i.detail).join(" ")}>{r.issues.map((i) => i.source).join(", ") || "All sources up to date"}</span></li>)}
            </ul>
            <p className="mt-1 flex flex-wrap gap-1">{rest.map((r) => <TrustBadge key={r.role} s={r.status} label={r.role} />)}</p>
          </Panel>
        </div>
      </div>
      <p className="shrink-0 text-[11px] text-ink-soft">The root cause in plain English, with no ticket to Support. That answers a common complaint in public reviews of data pipelines: needing help to understand failures.</p>
      <HevoAdds n={5} x={e} />
    </div>
  );
}
