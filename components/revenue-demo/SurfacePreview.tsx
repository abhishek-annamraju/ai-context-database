"use client";
/**
 * One grounded answer on five surfaces: same facts and citations, different length. The tabs and
 * the surface are separate so a screen can put the tabs where it likes (Step 6 puts them on the
 * grounded pane, with Web as the brief itself).
 */
import type { Answer } from "@/lib/demos/revenue/answer";
import { SOURCES } from "@/lib/demos/revenue/data";
import type { View } from "@/lib/demos/revenue/roles";
import { SURFACES, toSurface, type Item, type SurfaceId } from "@/lib/demos/revenue/surfaces";
import { Chip, Cites, cx } from "./parts";

const tone = (k: Item["kind"]) => (k === "abstain" ? "text-tint-violet-ink" : k === "risk" ? "text-tint-amber-ink" : "text-ink");

/** The surface tabs. Arrow keys move between them. */
export function SurfaceTabs({ tab, onTab, idPrefix }: { tab: SurfaceId; onTab: (t: SurfaceId) => void; idPrefix: string }) {
  const go = (i: number) => { const n = SURFACES[(i + SURFACES.length) % SURFACES.length].id; onTab(n); document.getElementById(`${idPrefix}-tab-${n}`)?.focus(); };
  return (
    <div role="tablist" aria-label="Show it on" className="flex gap-0.5 rounded-lg bg-paper-peri p-0.5">
      {SURFACES.map((x, i) => (
        <button key={x.id} id={`${idPrefix}-tab-${x.id}`} role="tab" type="button" data-cue={`surface-${x.id}`} aria-selected={tab === x.id} aria-controls={`${idPrefix}-panel`} tabIndex={tab === x.id ? 0 : -1}
          onClick={() => onTab(x.id)} onKeyDown={(e) => { if (e.key === "ArrowRight") { e.preventDefault(); go(i + 1); } if (e.key === "ArrowLeft") { e.preventDefault(); go(i - 1); } }}
          className={cx("min-h-[30px] flex-1 rounded-md px-1.5 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand", tab === x.id ? "bg-white text-brand-deep shadow-sm" : "text-ink hover:text-brand-deep")}>{x.label}</button>
      ))}
    </div>
  );
}

/** One surface's preview of the answer, as this role may see it. */
export function SurfaceBody({ answer, view, tab }: { answer: Answer; view: View; tab: SurfaceId }) {
  const s = toSurface(answer, view, tab, SOURCES);
  return (
    <div className="min-w-0" data-testid={`surface-${tab}`}>
        {tab === "web" && (
          <div className="rounded-xl border border-paper-line bg-white p-3 text-sm">
            <p className="font-semibold text-ink">{s.title}</p>
            <ul className="mt-2 space-y-1.5">{s.items.map((i, k) => <li key={k} className={tone(i.kind)}>{i.text}<Cites cites={i.cites} /></li>)}</ul>
            <Gaps s={s} />
          </div>
        )}
        {tab === "slack" && (
          <div className="mx-auto w-full max-w-md overflow-hidden rounded-xl border border-paper-line bg-white text-sm" data-testid="slack-card">
            <div className="flex items-center gap-2 border-b border-paper-line px-3 py-2"><span aria-hidden className="grid h-7 w-7 place-items-center rounded-md bg-brand text-xs font-bold text-white">RC</span><span className="font-semibold text-ink">Revenue Context Assistant</span><span className="text-xs text-ink-faint">App</span></div>
            <div className="space-y-1.5 px-3 py-2">
              <p className="font-semibold text-ink">{s.title}</p>
              {s.items.map((i, k) => <p key={k} className={cx("break-words", tone(i.kind))}>{i.kind === "risk" ? "⚠️ " : i.kind === "lead" ? "" : "• "}{i.text}</p>)}
              {s.abstentions.map((a) => <p key={a.topic} className="break-words text-tint-violet-ink">❔ {a.text}</p>)}
              {!!s.chips.length && <p className="flex flex-wrap gap-1">{s.chips.map((c) => <Chip key={c}>{c}</Chip>)}</p>}
              <details><summary className="inline-flex min-h-[32px] cursor-pointer items-center text-sm font-semibold text-brand-deep underline">View evidence ({s.evidence} passages)</summary><ul className="mt-1 space-y-1">{s.items.map((i, k) => <li key={k}><Cites cites={i.cites} label={i.text.slice(0, 40)} /></li>)}</ul></details>
            </div>
          </div>
        )}
        {tab === "email" && (
          <div className="rounded-xl border border-paper-line bg-white text-sm">
            <div className="border-b border-paper-line px-3 py-2"><p className="text-xs text-ink-faint">To: forecast call attendees</p><p className="break-words font-semibold text-ink">Subject: {s.subject}</p></div>
            <div className="space-y-2 px-3 py-2">
              <ul className="list-disc space-y-1 pl-5">{s.items.map((i, k) => <li key={k} className={tone(i.kind)}>{i.text}</li>)}</ul>
              <Gaps s={s} />
              {s.table && s.table.rows.length > 0 && (
                <table className="w-full table-fixed border-collapse text-xs">
                  <thead><tr>{s.table.columns.map((c) => <th key={c} scope="col" className="border-b border-paper-line px-1 py-1 text-left font-semibold text-ink">{c}</th>)}</tr></thead>
                  <tbody>{s.table.rows.map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j} className="break-words border-b border-paper-line px-1 py-1 align-top text-ink-soft">{c}</td>)}</tr>)}</tbody>
                </table>
              )}
              <div className="border-t border-paper-line pt-2 text-xs text-ink-faint">
                <p className="font-semibold text-ink-soft">Sources ({s.footer?.length})</p>
                <p className="break-words">{s.footer?.slice(0, 12).map((f) => `${f.source} ${f.ref} (${f.date})`).join("; ")}{(s.footer?.length ?? 0) > 12 ? `; and ${s.footer!.length - 12} more` : ""}</p>
              </div>
            </div>
          </div>
        )}
        {tab === "mobile" && (
          <div className="mx-auto w-full max-w-[360px] rounded-[2rem] border-4 border-ink bg-paper p-3" data-testid="mobile-frame">
            <div className="rounded-2xl bg-white p-3 shadow-card" role="group" aria-label="Push notification">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{s.push?.title}</p>
              <p className="break-words text-sm font-semibold text-ink">{s.push?.body}</p>
            </div>
            <ul className="mt-2 space-y-1.5">{s.items.map((i, k) => <li key={k} className={cx("break-words rounded-xl bg-white px-3 py-2 text-sm", tone(i.kind))}>{i.text}<Cites cites={i.cites} /></li>)}</ul>
            {s.abstentions.map((a) => <p key={a.topic} className="mt-1.5 break-words rounded-xl bg-tint-violet-soft px-3 py-2 text-sm text-tint-violet-ink">{a.text}</p>)}
          </div>
        )}
        {tab === "voice" && (
          <div className="rounded-xl border border-paper-line bg-white p-3 text-sm">
            <p className="text-xs font-semibold text-ink-soft">Spoken script, about {s.seconds} seconds</p>
            <p className="mt-1 break-words text-ink">{s.script}</p>
            <ul className="mt-2 space-y-1">{s.items.map((i, k) => <li key={k}><Cites cites={i.cites} label={`Sources for “${i.text.slice(0, 36)}…”`} /></li>)}</ul>
          </div>
        )}
    </div>
  );
}

function Gaps({ s }: { s: ReturnType<typeof toSurface> }) {
  if (!s.abstentions.length) return null;
  return (
    <div className="mt-2 rounded-lg bg-tint-violet-soft px-2.5 py-1.5 text-tint-violet-ink">
      <p className="text-xs font-semibold">Not sure</p>
      <ul className="space-y-1">{s.abstentions.map((a) => <li key={a.topic}>{a.text}<Cites cites={a.cites} label="Evidence" /></li>)}</ul>
    </div>
  );
}
