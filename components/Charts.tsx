"use client";
import { color as C } from "@/lib/theme";

/** Accuracy per rung as a line over bars, with the conflict dip visible. */
export function LadderChart({ rungs }: { rungs: { name: string; accuracy: number; correct: number; total: number }[] }) {
  const w = 760, h = 300, pad = { l: 40, r: 12, t: 16, b: 96 };
  const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
  const x = (i: number) => pad.l + (iw * (i + 0.5)) / rungs.length;
  const y = (v: number) => pad.t + ih * (1 - v);
  const bw = (iw / rungs.length) * 0.55;
  return (
    <figure>
    <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label="Accuracy ladder">
      {[0, 0.25, 0.5, 0.75, 1].map((v) => (
        <g key={v}>
          <line x1={pad.l} x2={w - pad.r} y1={y(v)} y2={y(v)} stroke={C.paper.line} />
          <text x={pad.l - 6} y={y(v) + 4} fontSize={10} textAnchor="end" fill={C.ink.faint}>{Math.round(v * 100)}%</text>
        </g>
      ))}
      {rungs.map((r, i) => {
        const dip = i > 0 && r.accuracy < rungs[i - 1].accuracy;
        return (
          <g key={r.name}>
            <rect x={x(i) - bw / 2} y={y(r.accuracy)} width={bw} height={ih * r.accuracy} rx={3} fill={dip ? C.bad.muted : i === rungs.length - 1 ? C.glow.DEFAULT : C.brand.muted}>
              <title>{`${r.name}: ${r.correct}/${r.total}`}</title>
            </rect>
            <text x={x(i)} y={y(r.accuracy) - 6} fontSize={10.5} textAnchor="middle" fill={C.ink.DEFAULT} fontWeight={600}>{dip ? "▼ " : ""}{Math.round(r.accuracy * 100)}%</text>
            <text x={x(i)} y={h - pad.b + 14} fontSize={10} textAnchor="end" fill={C.ink.soft} transform={`rotate(-38 ${x(i)} ${h - pad.b + 14})`}>{r.name}</text>
          </g>
        );
      })}
      <polyline points={rungs.map((r, i) => `${x(i)},${y(r.accuracy)}`).join(" ")} fill="none" stroke={C.brand.DEFAULT} strokeWidth={2} />
      {rungs.map((r, i) => <circle key={i} cx={x(i)} cy={y(r.accuracy)} r={3.5} fill={C.brand.DEFAULT} />)}
    </svg>
    <figcaption className="sr-only">
      {rungs.map((r, i) => `${r.name}: ${r.correct} of ${r.total}${i > 0 && r.accuracy < rungs[i - 1].accuracy ? " (a dip)" : ""}`).join("; ")}
    </figcaption>
    </figure>
  );
}

/** Which document fixed which question: one row per question, one column per rung. */
export function Heatmap({ rows, rungs }: { rows: { id: string; question: string; perRung: boolean[]; fixedBy: string | null }[]; rungs: string[] }) {
  const cell = 16;
  return (
    <div className="overflow-x-auto">
      <table className="text-xs">
        <thead>
          <tr>
            <th className="sticky left-0 bg-paper-card" />
            {rungs.map((r) => (
              <th key={r} scope="col" className="h-36 align-bottom" style={{ width: cell }}>
                <div className="w-4 origin-bottom-left translate-x-3 -rotate-[60deg] whitespace-nowrap font-normal text-ink-soft">{r}</div>
              </th>
            ))}
            <th className="pl-3 text-left font-medium text-ink-soft">Fixed by</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="sticky left-0 max-w-[260px] truncate bg-paper-card pr-3 text-ink-soft" title={r.question}>{r.id} · {r.question}</td>
              {r.perRung.map((ok, i) => {
                const first = ok && (i === 0 || !r.perRung[i - 1]);
                const label = `${rungs[i]}: ${first ? "fixed here" : ok ? "correct" : "wrong"}`;
                return (
                  <td key={i} style={{ width: cell, height: cell }} className="p-[1px]">
                    <div title={label} className="grid h-3.5 w-3.5 place-items-center rounded-sm text-[9px] leading-none" style={{ background: first ? C.glow.DEFAULT : ok ? C.ok.muted : C.paper.peri, color: first ? C.paper.card : C.ok.DEFAULT }}>
                      <span aria-hidden>{first ? "★" : ok ? "✓" : ""}</span>
                      <span className="sr-only">{label}</span>
                    </div>
                  </td>
                );
              })}
              <td className="whitespace-nowrap pl-3 text-ink-soft">{r.fixedBy ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Two strengths -> four tiers. */
export function TierQuadrant({ points }: { points: { id: string; title: string; established: number; fresh: number; tier: string }[] }) {
  const s = 360, pad = 34;
  const x = (v: number) => pad + v * (s - pad - 10);
  const y = (v: number) => s - pad - v * (s - pad - 10);
  const color: Record<string, string> = { front_of_mind: C.glow.DEFAULT, dormant: C.brand.DEFAULT, on_probation: C.cyan.deep, archived: C.ink.faint };
  return (
    <svg viewBox={`0 0 ${s} ${s}`} className="h-auto w-full max-w-md" role="img" aria-label="Memory tiers">
      <rect x={x(0.5)} y={y(1)} width={x(1) - x(0.5)} height={y(0.5) - y(1)} fill={C.glow.soft} />
      <rect x={x(0.5)} y={y(0.5)} width={x(1) - x(0.5)} height={y(0) - y(0.5)} fill={C.paper.blue} />
      <rect x={x(0)} y={y(1)} width={x(0.5) - x(0)} height={y(0.5) - y(1)} fill={C.cyan.soft} />
      <rect x={x(0)} y={y(0.5)} width={x(0.5) - x(0)} height={y(0) - y(0.5)} fill={C.paper.peri} />
      <text x={x(0.98)} y={y(0.96)} fontSize={10} textAnchor="end" fill={C.glow.DEFAULT}>Front of mind</text>
      <text x={x(0.98)} y={y(0.04)} fontSize={10} textAnchor="end" fill={C.brand.DEFAULT}>Dormant</text>
      <text x={x(0.02)} y={y(0.96)} fontSize={10} fill={C.cyan.deep}>On probation</text>
      <text x={x(0.02)} y={y(0.04)} fontSize={10} fill={C.ink.faint}>Archived</text>
      <text x={s / 2} y={s - 6} fontSize={10} textAnchor="middle" fill={C.ink.soft}>established →</text>
      <text x={10} y={s / 2} fontSize={10} textAnchor="middle" fill={C.ink.soft} transform={`rotate(-90 10 ${s / 2})`}>fresh →</text>
      {points.map((p) => (
        <circle key={p.id} cx={x(p.established)} cy={y(p.fresh)} r={4.5} fill={color[p.tier] ?? C.ink.faint} stroke={C.paper.card} strokeWidth={1}>
          <title>{`${p.title}: established ${p.established.toFixed(2)}, fresh ${p.fresh.toFixed(2)}`}</title>
        </circle>
      ))}
    </svg>
  );
}

export function HBar({ data, color = C.brand.DEFAULT }: { data: { label: string; value: number; color?: string }[]; color?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="space-y-1.5">
      {data.map((d) => (
        <div key={d.label} className="grid grid-cols-[140px_1fr_40px] items-center gap-2 text-sm">
          <span className="truncate text-ink-soft">{d.label}</span>
          <div className="h-3 rounded bg-paper-peri"><div className="h-3 rounded" style={{ width: `${(d.value / max) * 100}%`, background: d.color ?? color }} /></div>
          <span className="text-right tabular-nums">{d.value}</span>
        </div>
      ))}
    </div>
  );
}
