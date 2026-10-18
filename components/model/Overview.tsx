"use client";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Button, ErrorNote, cx } from "@/components/ui";
import { CARDS, familyOf } from "@/lib/model/types";
import { Architecture } from "./Architecture";
import { Ring } from "./ReviewDeck";
import { tintAt } from "@/lib/tints";
import { FAMILY_HEX, SEV_TONE, isConfirmed, useModel } from "./shared";

/** The calm entry point: what the model holds, what needs attention, and where it came from. */
export function Overview() {
  const { view, go } = useModel();
  const r = view.readiness;
  const top = r.findings.find((f) => f.severity !== "info");
  const cardItems = view.model.items.filter((i) => i.status !== "superseded" && (CARDS as readonly string[]).includes(i.family));
  const total = cardItems.length, confirmed = cardItems.filter(isConfirmed).length;
  const conf = (f: string) => cardItems.filter((i) => i.family === f && isConfirmed(i)).length;
  const more: { view: string; label: string; detail: string; icon: string }[] = [
    { view: "processes", label: "Processes & lifecycles", detail: `${view.model.items.filter((i) => i.family === "process").length} processes`, icon: "target" },
    { view: "governance", label: "Governance & ownership", detail: `${view.model.items.filter((i) => !i.owner && (i.required || i.criticality === "critical")).length} need an owner`, icon: "shield" },
    { view: "provenance", label: "Sources & provenance", detail: `${Object.keys(view.evidence).length} items with evidence`, icon: "file" },
    { view: "versions", label: "Versions & history", detail: view.approved ? `Approved v${view.approved}` : "Not approved yet", icon: "book" },
    { view: "taxonomy", label: "Taxonomy & schema", detail: `${new Set(view.model.items.map((i) => i.family)).size} families, ${view.stores.length} stores`, icon: "table" },
    { view: "io", label: "Import, export & templates", detail: "YAML · JSON · template updates", icon: "upload" },
    { view: "readiness", label: "Readiness & gaps", detail: `${r.counts.blocker} blocking · ${r.counts.warning} warnings`, icon: "warn" },
  ];
  return (
    <div className="space-y-8">
      <Architecture />
      <section aria-label="Readiness" className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-paper-line bg-white px-5 py-3.5 shadow-card">
        <span className="font-semibold text-ink">{r.total ? `${r.covered} of ${r.total} key questions covered` : "No questions from Step 1 yet"}</span>
        <span className="text-sm text-ink"><strong className={r.counts.blocker ? "text-bad" : "text-tint-teal-ink"}>{r.counts.blocker}</strong> blocking · <strong>{r.counts.warning}</strong> warnings · {r.counts.info} notes</span>
        {top ? (
          <span className="flex min-w-0 flex-1 basis-full items-center gap-2 text-sm text-ink sm:basis-0">
            <span className={cx("rounded-md border px-1.5 py-0.5 text-[11px] font-semibold uppercase", SEV_TONE[top.severity])}>{top.severity}</span>
            <span className="truncate">{top.title}</span>
            <button onClick={() => (top.itemId ? go({ item: top.itemId }) : go({ view: "readiness" }))} className="shrink-0 font-medium text-brand-deep hover:underline">Fix →</button>
          </span>
        ) : <span className="flex-1 text-sm text-tint-teal-ink">Nothing needs attention.</span>}
        <button onClick={() => go({ view: "readiness" })} className="text-sm font-medium text-brand-deep hover:underline">View all</button>
      </section>

      {view.proposals.length > 0 && <Proposals />}

      <section aria-label="Make it yours" className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <button onClick={() => go({ view: "deck", family: null })} className="group flex items-center gap-4 rounded-3xl bg-gradient-to-br from-brand to-tint-violet-solid p-5 text-left text-white shadow-lift transition-transform motion-safe:duration-150 hover:-translate-y-0.5">
          <span className="text-white"><Ring value={confirmed} total={total} size={72} label={`${confirmed} of ${total} confirmed`} /></span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold uppercase tracking-widest text-white/85">Review deck</span>
            <span className="mt-0.5 block font-serif text-xl font-semibold">{confirmed ? `${confirmed} of ${total} confirmed. Keep going` : "Make the industry defaults yours"}</span>
            <span className="mt-1 block text-sm text-white/90">One card at a time: keep, tweak or set aside. <span className="font-semibold group-hover:underline">Start →</span></span>
          </span>
        </button>
        <button onClick={() => go({ view: "relationships", family: null })} className="group flex items-center gap-4 rounded-3xl border-2 border-tint-cyan-line bg-tint-cyan-soft p-5 text-left shadow-card transition-transform motion-safe:duration-150 hover:-translate-y-0.5">
          <MiniMap />
          <span className="min-w-0">
            <span className="block text-xs font-semibold uppercase tracking-widest text-tint-cyan-ink">Model map</span>
            <span className="mt-0.5 block font-serif text-xl font-semibold text-ink">{view.model.links.length} relationships</span>
            <span className="mt-1 block text-sm text-ink">See how terms, documents, data and rules connect. <span className="font-semibold text-tint-cyan-ink group-hover:underline">Explore →</span></span>
          </span>
        </button>
      </section>

      <section aria-labelledby="cards-h">
        <h2 id="cards-h" className="sr-only">What the model holds</h2>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {view.cards.map((c) => {
            const t = tintAt(c.tint);
            return (
              <li key={c.family}>
                <button onClick={() => go({ view: "collection", family: c.family })} className={cx("group flex h-full w-full flex-col rounded-2xl border-2 p-5 text-left shadow-card transition-colors", t.card, "hover:border-ink/25")}>
                  <span className="flex items-start gap-3">
                    <span className={cx("grid h-12 w-12 shrink-0 place-items-center rounded-xl shadow-sm", t.tile)}><Icon name={c.icon} className="h-6 w-6" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-serif text-lg font-semibold leading-snug text-ink">{c.label}</span>
                      <span className="mt-0.5 block text-sm text-ink">{c.blurb}</span>
                    </span>
                  </span>
                  <span className="mt-4 flex flex-wrap gap-1.5" aria-label="Examples">
                    {c.examples.map((e) => <span key={e} className="rounded-full bg-white/80 px-2.5 py-1 text-xs font-medium text-ink">{e}</span>)}
                  </span>
                  <span className="mt-auto flex items-center justify-between gap-2 pt-4 text-sm">
                    <span className={cx("flex items-center gap-2 font-semibold", t.ink)}>
                      <Ring value={conf(c.family)} total={c.count} size={28} label={`${conf(c.family)} of ${c.count} confirmed`} />
                      <span>{c.count} {c.count === 1 ? familyOf(c.family).singular.toLowerCase() : "items"}<span className="block text-xs font-medium">{conf(c.family)} confirmed{c.attention ? <span className="text-bad"> · {c.attention} need attention</span> : null}</span></span>
                    </span>
                    <span className={cx("font-medium group-hover:underline", t.ink)}>Open →</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="origins-h" className="rounded-2xl border border-paper-line bg-white p-5 shadow-card">
        <h2 id="origins-h" className="font-serif text-lg font-semibold text-ink">Where this came from</h2>
        <p className="mt-1 text-sm text-ink-soft">The model starts from your industry and your Step 1 answers, not from documents. Documents later suggest changes for you to approve.</p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {view.origins.map((o) => (
            <li key={o.kind}>
              <button onClick={() => go({ view: "collection", family: null, origin: o.kind })} className="flex w-full items-center justify-between gap-2 rounded-xl border border-paper-line px-3 py-2.5 text-left hover:border-brand/40 hover:bg-brand-soft/40">
                <span className="text-sm font-medium text-ink">{o.label}</span>
                <span className="text-sm font-semibold text-brand-deep">{o.count}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="more-h">
        <h2 id="more-h" className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-soft">More model details</h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {more.map((m) => (
            <li key={m.view}>
              <button onClick={() => go({ view: m.view })} className="flex w-full items-center gap-3 rounded-xl border border-paper-line bg-white px-3 py-3 text-left shadow-card hover:border-brand/40">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-deep"><Icon name={m.icon} className="h-5 w-5" /></span>
                <span className="min-w-0"><span className="block text-sm font-semibold text-ink">{m.label}</span><span className="block truncate text-xs text-ink-soft">{m.detail}</span></span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Suggested changes from Wis, extraction, feedback or the template: nothing applies until someone accepts it. */
export function Proposals() {
  const { view, reload } = useModel();
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);
  const decide = async (id: number, accept: boolean) => {
    setBusy(id);
    setError(null);
    try {
      const { api } = await import("@/lib/client/api");
      await api("/api/model", { method: "POST", json: { op: "decide", id, accept } });
      await reload();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  };
  return (
    <section aria-labelledby="props-h" className="rounded-2xl border-2 border-tint-violet-line bg-tint-violet-soft p-5">
      <h2 id="props-h" className="font-serif text-lg font-semibold text-ink">Suggested changes <span className="text-tint-violet-ink">({view.proposals.length})</span></h2>
      <p className="text-sm text-ink">Proposed, not applied. Accept to change the model; every accepted change is recorded.</p>
      <ErrorNote error={error} />
      <ul className="mt-3 space-y-3">
        {view.proposals.map((p) => (
          <li key={p.id} className="rounded-xl border border-tint-violet-line bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold text-ink">{p.title}</div>
                <div className="text-xs text-ink-soft">From {p.source === "wis" ? "Wis" : p.source === "profile" ? "your Step 1 answers" : p.source} · {String(p.created_at).slice(0, 16).replace("T", " ")}</div>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" disabled={busy === p.id} onClick={() => decide(p.id, false)}>Reject</Button>
                <Button variant="primary" disabled={busy === p.id || !p.preview.length} onClick={() => decide(p.id, true)}>Accept</Button>
              </div>
            </div>
            {p.rationale && <p className="mt-1 text-sm text-ink-soft">{p.rationale}</p>}
            <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-ink" aria-label="What it would change">
              {p.preview.slice(0, 8).map((d) => <li key={d}>{d}</li>)}
              {p.preview.length > 8 && <li>and {p.preview.length - 8} more</li>}
            </ul>
            {p.errors.length > 0 && <p className="mt-1 text-xs text-bad">{p.errors.join(" ")}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A tiny static picture of the model: six family dots and the links between them. */
function MiniMap() {
  const pts = CARDS.map((f, i) => ({ f, x: 40 + 30 * Math.cos((i / CARDS.length) * Math.PI * 2), y: 40 + 30 * Math.sin((i / CARDS.length) * Math.PI * 2) }));
  return (
    <svg width="80" height="80" viewBox="0 0 80 80" aria-hidden className="shrink-0">
      {pts.map((a, i) => pts.slice(i + 1).map((b) => <line key={`${a.f}${b.f}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#A9E3F5" strokeWidth={1.2} />))}
      {pts.map((p) => <circle key={p.f} cx={p.x} cy={p.y} r={7} fill={FAMILY_HEX(p.f).solid} />)}
    </svg>
  );
}
