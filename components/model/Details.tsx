"use client";
import { useEffect, useMemo, useState } from "react";
import { Button, ErrorNote, Spinner, cx } from "@/components/ui";
import { api } from "@/lib/client/api";
import type { ModelDiff } from "@/lib/model/io";
import { FAMILIES, LINK_KINDS, familyOf } from "@/lib/model/types";
import { tintAt } from "@/lib/tints";
import { Empty, Field, FamilyIcon, ItemRow, ORIGIN_LABEL, Pill, SEV_TONE, Select, itemById, nameOf, useModel } from "./shared";

function Head({ title, intro }: { title: string; intro: string }) {
  return (
    <div className="mb-4">
      <h2 className="font-serif text-2xl font-semibold text-ink">{title}</h2>
      <p className="text-sm text-ink-soft">{intro}</p>
    </div>
  );
}

function DiffList({ diff }: { diff: ModelDiff }) {
  const { view } = useModel();
  const n = diff.added.length + diff.removed.length + diff.changed.length + diff.linksAdded.length + diff.linksRemoved.length;
  if (!n) return <p className="text-sm text-ink-soft">No differences.</p>;
  return (
    <ul className="space-y-1 text-sm text-ink">
      {diff.added.map((x) => <li key={`a${x.id}`}><Pill className="bg-ok-soft text-tint-teal-ink">added</Pill> {x.name} <span className="text-ink-soft">({familyOf(x.family).singular})</span></li>)}
      {diff.removed.map((x) => <li key={`r${x.id}`}><Pill className="bg-bad-soft text-bad">removed</Pill> {x.name}</li>)}
      {diff.changed.map((x) => <li key={`c${x.id}`}><Pill className="bg-tint-amber-soft text-tint-amber-ink">changed</Pill> {x.name}: <span className="text-ink-soft">{x.fields.join(", ")}</span></li>)}
      {diff.linksAdded.map((l, i) => <li key={`la${i}`}><Pill className="bg-ok-soft text-tint-teal-ink">link</Pill> {nameOf(view, l.src)} {l.kind.replace(/_/g, " ")} {nameOf(view, l.dst)}</li>)}
      {diff.linksRemoved.map((l, i) => <li key={`lr${i}`}><Pill className="bg-bad-soft text-bad">unlink</Pill> {l.src} {l.kind.replace(/_/g, " ")} {l.dst}</li>)}
    </ul>
  );
}

// ------------------------------------------------------------------ review & approve
export function Review({ approving }: { approving: boolean }) {
  const { view, go, reload } = useModel();
  const r = view.readiness;
  const [ack, setAck] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState<number | null>(null);
  const blockers = r.findings.filter((f) => f.severity === "blocker");
  const warnings = r.findings.filter((f) => f.severity === "warning");
  const infos = r.findings.filter((f) => f.severity === "info");
  const allAck = warnings.every((w) => ack.includes(w.id));
  const approve = async () => {
    setBusy(true), setError(null);
    try {
      const res = await api<{ version: number }>("/api/model", { method: "POST", json: { op: "approve", acknowledged: ack, note: note || undefined } });
      setDone(res.version);
      await reload();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const Group = ({ title, list, sev }: { title: string; list: typeof blockers; sev: "blocker" | "warning" | "info" }) => list.length ? (
    <section aria-labelledby={`g-${sev}`}>
      <h3 id={`g-${sev}`} className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-soft">{title} ({list.length})</h3>
      <ul className="space-y-2">
        {list.map((f) => (
          <li key={f.id} className={cx("rounded-xl border p-3", SEV_TONE[sev])}>
            <div className="flex flex-wrap items-start gap-3">
              {sev === "warning" && approving && <input type="checkbox" aria-label={`Acknowledge: ${f.title}`} checked={ack.includes(f.id)} onChange={(e) => setAck(e.target.checked ? [...ack, f.id] : ack.filter((x) => x !== f.id))} className="mt-1 h-4 w-4 accent-brand" />}
              <div className="min-w-0 flex-1">
                <div className="font-medium text-ink">{f.title}</div>
                <div className="text-sm text-ink">{f.detail}</div>
                <div className="mt-1 text-sm text-ink-soft">Fix: {f.fix}</div>
              </div>
              {f.itemId && <Button variant="secondary" onClick={() => go({ item: f.itemId! })}>Open</Button>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  ) : null;
  return (
    <div className="space-y-6">
      <Head title={approving ? "Review and approve the model" : "Readiness & gaps"} intro="Findings, not a score: each says what's wrong, why it matters and how to fix it. Blockers stop approval; warnings need acknowledging; notes are information." />
      <section className="rounded-2xl border border-paper-line bg-white p-5 shadow-card">
        <h3 className="font-semibold text-ink">Your questions</h3>
        {r.questions.length ? (
          <ul className="mt-2 space-y-1.5">
            {r.questions.map((q) => (
              <li key={q.text} className="flex flex-wrap items-start gap-2 text-sm">
                <span aria-hidden className={cx("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] text-white", q.covered ? "bg-ok" : "bg-warn")}>{q.covered ? "✓" : "!"}</span>
                <span className="min-w-0 flex-1 text-ink">{q.text}<span className="sr-only">{q.covered ? " (covered)" : " (not covered)"}</span>
                  <span className="block text-xs text-ink-soft">{q.items.length ? `Uses ${q.items.map((i) => nameOf(view, i)).join(", ")}` : "Nothing in the model supports it yet"}{q.blockedBy.length ? ` · blocked by ${q.blockedBy.map((i) => nameOf(view, i)).join(", ")}` : ""}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-1 text-sm text-ink-soft">No questions from Step 1. Add some in Step 1 so readiness has something to check against.</p>}
      </section>
      <Group title="Blocking" list={blockers} sev="blocker" />
      <Group title="Warnings" list={warnings} sev="warning" />
      <details className="rounded-2xl border border-paper-line bg-white p-4">
        <summary className="cursor-pointer text-sm font-semibold text-ink">Notes ({infos.length})</summary>
        <div className="mt-3"><Group title="Notes" list={infos} sev="info" /></div>
      </details>
      {approving && (
        <section className="rounded-2xl border-2 border-brand/30 bg-white p-5 shadow-card" aria-labelledby="approve-h">
          <h3 id="approve-h" className="font-serif text-lg font-semibold text-ink">What you&apos;re approving</h3>
          <p className="mt-1 text-sm text-ink">{view.model.items.filter((i) => i.status !== "superseded").length} items and {view.model.links.length} relationships. Draft items become active; a snapshot is kept as an approved version with your name, the time and the warnings you acknowledged.</p>
          {view.changedSinceApproved && <div className="mt-3"><div className="text-sm font-semibold text-ink">Changes since version {view.approved}</div><DiffList diff={view.changedSinceApproved} /></div>}
          <div className="mt-3"><Field label="Note for the record (optional)" value={note} onChange={setNote} /></div>
          <ErrorNote error={error} />
          {done ? <p className="mt-3 font-medium text-tint-teal-ink" role="status">✓ Approved as version {done}.</p> : (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button variant="primary" disabled={busy || blockers.length > 0 || !allAck} onClick={approve}>{busy ? "Approving…" : "Approve model"}</Button>
              <span className="text-sm text-ink-soft">{blockers.length ? `Fix ${blockers.length} blocking ${blockers.length === 1 ? "issue" : "issues"} first.` : !allAck ? `Acknowledge ${warnings.filter((w) => !ack.includes(w.id)).length} warnings to continue.` : "Ready to approve."}</span>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ relationships
const KIND_COLOR: Record<string, string> = { derives_from: "#4F46E5", applies_to: "#0E9ACB", part_of: "#0F9B78", supersedes: "#64708B", narrower: "#7C4DFF", broader: "#7C4DFF", conflicts_with: "#E0457A", related_to: "#D97F00" };
export function Relationships({ focus }: { focus: string | null }) {
  const { view, go } = useModel();
  const linked = useMemo(() => [...new Set(view.model.links.flatMap((l) => [l.src, l.dst]))], [view]);
  const [center, setCenter] = useState(focus && itemById(view, focus) ? focus : linked[0] ?? "");
  const [kind, setKind] = useState("all");
  const ls = view.model.links.filter((l) => (l.src === center || l.dst === center) && (kind === "all" || l.kind === kind));
  const nbrs = ls.map((l) => ({ id: l.src === center ? l.dst : l.src, l, out: l.src === center }));
  const W = 640, H = 420, R = 160;
  const chain = (id: string, depth = 0, seen = new Set<string>()): string[] => (depth > 4 || seen.has(id) ? [] : (seen.add(id), view.model.links.filter((l) => l.src === id && l.kind === "derives_from").flatMap((l) => [l.dst, ...chain(l.dst, depth + 1, seen)])));
  const deps = center ? [...new Set(chain(center))] : [];
  return (
    <div>
      <Head title="Relationships & dependencies" intro="Pick an item to see what it defines, depends on, applies to or replaces. Click a neighbour to move to it." />
      <div className="mb-4 grid gap-3 sm:grid-cols-[2fr_1fr]">
        <Select label="Item" value={center} onChange={setCenter} options={linked.map((id) => ({ value: id, label: `${nameOf(view, id)} (${familyOf(itemById(view, id)?.family ?? "").singular})` }))} />
        <Select label="Relationship" value={kind} onChange={setKind} options={[{ value: "all", label: "All kinds" }, ...LINK_KINDS.map((k) => ({ value: k, label: k.replace(/_/g, " ") }))]} />
      </div>
      {center ? (
        <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
          <figure className="rounded-2xl border border-paper-line bg-white p-3 shadow-card">
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${nameOf(view, center)} and its ${nbrs.length} related items`} className="h-auto w-full">
              {nbrs.map((n, i) => {
                const a = (i / Math.max(1, nbrs.length)) * Math.PI * 2 - Math.PI / 2;
                const x = W / 2 + R * Math.cos(a), y = H / 2 + R * 0.85 * Math.sin(a);
                const c = KIND_COLOR[n.l.kind] ?? "#64708B";
                return (
                  <g key={`${n.id}${n.l.kind}`}>
                    <line x1={W / 2} y1={H / 2} x2={x} y2={y} stroke={c} strokeWidth={2} strokeDasharray={n.out ? undefined : "5 4"} />
                    <text x={(W / 2 + x) / 2} y={(H / 2 + y) / 2 - 4} textAnchor="middle" fontSize="11" fill={c}>{n.l.kind.replace(/_/g, " ")}</text>
                    <g role="button" tabIndex={0} aria-label={`Go to ${nameOf(view, n.id)}`} onClick={() => setCenter(n.id)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setCenter(n.id)} className="cursor-pointer">
                      <rect x={x - 70} y={y - 16} width={140} height={32} rx={10} fill="#fff" stroke={c} strokeWidth={1.5} />
                      <text x={x} y={y + 4} textAnchor="middle" fontSize="12" fill="#171A35">{nameOf(view, n.id).slice(0, 20)}</text>
                    </g>
                  </g>
                );
              })}
              <rect x={W / 2 - 85} y={H / 2 - 20} width={170} height={40} rx={12} fill="#4F46E5" />
              <text x={W / 2} y={H / 2 + 5} textAnchor="middle" fontSize="13" fontWeight="600" fill="#fff">{nameOf(view, center).slice(0, 24)}</text>
            </svg>
            <figcaption className="mt-1 text-xs text-ink-soft">Solid lines go out from the centre item; dashed lines point into it.</figcaption>
          </figure>
          <div className="space-y-4">
            <Button variant="secondary" onClick={() => go({ item: center })}>Open {nameOf(view, center)}</Button>
            <ul className="space-y-1.5 text-sm">
              {nbrs.map((n) => <li key={`${n.id}${n.l.kind}`} className="text-ink">{n.out ? <>→ <strong>{n.l.kind.replace(/_/g, " ")}</strong> {nameOf(view, n.id)}</> : <>{nameOf(view, n.id)} <strong>{n.l.kind.replace(/_/g, " ")}</strong> →</>}</li>)}
            </ul>
            {deps.length > 0 && <div><div className="text-sm font-semibold text-ink">Everything it&apos;s derived from</div><p className="text-sm text-ink">{deps.map((d) => nameOf(view, d)).join(" · ")}</p></div>}
          </div>
        </div>
      ) : <Empty>No relationships yet.</Empty>}
    </div>
  );
}

// ------------------------------------------------------------------ versions
export function Versions() {
  const { view, reload } = useModel();
  const [a, setA] = useState(String(view.versions.find((v) => v.kind === "approved")?.version ?? view.versions[0]?.version ?? ""));
  const [b, setB] = useState("current");
  const [diff, setDiff] = useState<ModelDiff | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!a) return;
    api<ModelDiff>(`/api/model?diff=${a},${b}`).then(setDiff, setError);
  }, [a, b, view]);
  const restore = async (v: number) => {
    setBusy(true), setError(null);
    try {
      await api("/api/model", { method: "POST", json: { op: "restore", version: v } });
      await reload();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const opts = [{ value: "current", label: "Current draft" }, ...view.versions.map((v) => ({ value: String(v.version), label: `v${v.version} · ${v.kind === "approved" ? "approved" : v.label ?? "draft"}` }))];
  return (
    <div>
      <Head title="Versions & history" intro="Draft checkpoints and approved snapshots. Compare any two, or restore one as the current draft; approved snapshots never change." />
      <ErrorNote error={error} />
      {view.versions.length ? (
        <>
          <ul className="mb-5 space-y-2">
            {view.versions.map((v) => (
              <li key={v.version} className="flex flex-wrap items-center gap-3 rounded-xl border border-paper-line bg-white px-4 py-3">
                <Pill className={v.kind === "approved" ? "bg-ok-soft text-tint-teal-ink" : "bg-tint-amber-soft text-tint-amber-ink"}>{v.kind}</Pill>
                <span className="font-medium text-ink">v{v.version} {v.label && `· ${v.label}`}</span>
                <span className="text-sm text-ink-soft">{v.actor ?? "—"} · {String(v.at).slice(0, 16).replace("T", " ")}</span>
                {typeof v.summary.note === "string" && v.summary.note && <span className="text-sm text-ink">“{v.summary.note}”</span>}
                <span className="flex-1" />
                <Button variant="secondary" disabled={busy} onClick={() => restore(v.version)}>Restore as draft</Button>
              </li>
            ))}
          </ul>
          <div className="rounded-2xl border border-paper-line bg-white p-5 shadow-card">
            <div className="grid gap-3 sm:grid-cols-2">
              <Select label="Compare" value={a} onChange={setA} options={opts.filter((o) => o.value !== "current")} />
              <Select label="With" value={b} onChange={setB} options={opts} />
            </div>
            <div className="mt-4">{diff ? <DiffList diff={diff} /> : <Spinner />}</div>
          </div>
        </>
      ) : <Empty>No versions yet. Save a draft or approve the model to create one.</Empty>}
    </div>
  );
}

// ------------------------------------------------------------------ governance
export function Governance() {
  const { view, act, go } = useModel();
  const live = view.model.items.filter((i) => i.status !== "superseded");
  const owners = [...new Set(live.map((i) => i.owner).filter(Boolean) as string[])].sort();
  const missing = live.filter((i) => !i.owner && (i.required || i.criticality === "critical"));
  const roles = live.filter((i) => i.family === "role");
  const [pick, setPick] = useState<Record<string, string>>({});
  return (
    <div className="space-y-6">
      <Head title="Governance & ownership" intro="Who owns what, who approved which version, and which important items still have no owner." />
      <section>
        <h3 className="mb-2 font-semibold text-ink">Important items without an owner ({missing.length})</h3>
        {missing.length ? (
          <ul className="space-y-2">
            {missing.map((i) => (
              <li key={i.id} className="flex flex-wrap items-end gap-3 rounded-xl border border-paper-line bg-white px-4 py-3">
                <button onClick={() => go({ item: i.id })} className="min-w-0 flex-1 text-left font-medium text-ink hover:underline">{i.name} <span className="text-xs text-ink-soft">({familyOf(i.family).singular})</span></button>
                <div className="w-56"><Select label="Owner" value={pick[i.id] ?? ""} onChange={(v) => setPick({ ...pick, [i.id]: v })} options={[{ value: "", label: "Choose a role…" }, ...roles.map((r) => ({ value: r.name, label: r.name }))]} /></div>
                <Button variant="secondary" disabled={!pick[i.id]} onClick={() => act([{ type: "set_owner", id: i.id, owner: pick[i.id] }], "Owner set in Governance")}>Set</Button>
              </li>
            ))}
          </ul>
        ) : <Empty>Every important item has an owner.</Empty>}
      </section>
      <section>
        <h3 className="mb-2 font-semibold text-ink">Owners</h3>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {owners.map((o) => <li key={o} className="rounded-xl border border-paper-line bg-white px-4 py-3"><div className="font-medium text-ink">{o}</div><div className="text-sm text-ink-soft">{live.filter((i) => i.owner === o).length} items</div></li>)}
        </ul>
      </section>
      <section>
        <h3 className="mb-2 font-semibold text-ink">Approvals</h3>
        {view.versions.filter((v) => v.kind === "approved").length ? (
          <ul className="space-y-1 text-sm text-ink">{view.versions.filter((v) => v.kind === "approved").map((v) => <li key={v.version}>v{v.version} approved by {v.actor ?? "—"} on {String(v.at).slice(0, 10)}{Array.isArray(v.summary.acknowledged) && v.summary.acknowledged.length ? `, ${v.summary.acknowledged.length} warnings acknowledged` : ""}</li>)}</ul>
        ) : <Empty>Not approved yet.</Empty>}
      </section>
      <section>
        <h3 className="mb-2 font-semibold text-ink">Roles & authority</h3>
        <ul className="grid gap-2 lg:grid-cols-2">{roles.map((r) => <li key={r.id}><ItemRow it={r} onOpen={() => go({ item: r.id })} /></li>)}</ul>
      </section>
    </div>
  );
}

// ------------------------------------------------------------------ provenance
export function Provenance() {
  const { view, go } = useModel();
  const live = view.model.items.filter((i) => i.status !== "superseded");
  const kinds = ["fragment", "schema", "document", "file", "human"] as const;
  const counts = Object.fromEntries(kinds.map((k) => [k, live.filter((i) => (view.evidence[i.id] ?? []).some((e) => e.kind === k)).length]));
  const without = live.filter((i) => i.required && !(view.evidence[i.id] ?? []).length);
  return (
    <div className="space-y-6">
      <Head title="Sources & provenance" intro="Where each item came from (origin) and what supports it (evidence). Evidence only lists what exists: extracted passages, connected columns, classified documents." />
      <section>
        <h3 className="mb-2 font-semibold text-ink">Origins</h3>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(ORIGIN_LABEL).map(([k, label]) => ({ k, label, n: live.filter((i) => i.origins.some((o) => o.kind === k)).length })).filter((x) => x.n).map((x) => (
            <li key={x.k}><button onClick={() => go({ view: "collection", family: null, origin: x.k })} className="flex w-full justify-between rounded-xl border border-paper-line bg-white px-4 py-3 text-left hover:border-brand/40"><span className="text-sm font-medium text-ink">{x.label}</span><span className="font-semibold text-brand-deep">{x.n}</span></button></li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className="mb-2 font-semibold text-ink">Evidence</h3>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {kinds.map((k) => <li key={k} className="rounded-xl border border-paper-line bg-white px-4 py-3"><div className="text-sm text-ink-soft">{{ fragment: "Extracted passages", schema: "Database columns", document: "Classified documents", file: "Files", human: "Human verification" }[k]}</div><div className="text-xl font-semibold text-ink">{counts[k]}</div><div className="text-xs text-ink-soft">items</div></li>)}
        </ul>
        {!view.extracted && <p className="mt-2 text-sm text-ink-soft">Nothing has been extracted yet, so no passages support concepts or rules. That&apos;s expected before Step 5.</p>}
      </section>
      <section>
        <h3 className="mb-2 font-semibold text-ink">Needed by a question, no evidence yet ({without.length})</h3>
        {without.length ? <ul className="grid gap-2 lg:grid-cols-2">{without.map((i) => <li key={i.id}><ItemRow it={i} onOpen={() => go({ item: i.id })} /></li>)}</ul> : <Empty>Every required item has some evidence.</Empty>}
      </section>
    </div>
  );
}

// ------------------------------------------------------------------ taxonomy & schema
export function Taxonomy() {
  const { view, go } = useModel();
  return (
    <div className="space-y-6">
      <Head title="Taxonomy & schema" intro="The families of knowledge, what each must hold, the relationship kinds, and how the logical stores map to storage. Families are extensible: a domain can add its own." />
      <section>
        <h3 className="mb-2 font-semibold text-ink">Families</h3>
        <ul className="grid gap-3 md:grid-cols-2">
          {Object.values(FAMILIES).map((f) => {
            const items = view.model.items.filter((i) => i.family === f.id && i.status !== "superseded");
            const subtypes = [...new Set(items.map((i) => i.subtype).filter(Boolean))];
            return (
              <li key={f.id} className={cx("rounded-2xl border-2 p-4", tintAt(f.tint).card)}>
                <div className="flex items-center gap-3"><FamilyIcon family={f.id} size="sm" /><button onClick={() => go({ view: "collection", family: f.id })} className="font-semibold text-ink hover:underline">{f.label}</button><span className="text-sm text-ink">{items.length}</span></div>
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  <dt className="font-medium text-ink">Required</dt><dd className="text-ink">{f.required.map((p) => p.split(".").pop()).join(", ") || "—"}</dd>
                  <dt className="font-medium text-ink">Specific fields</dt><dd className="text-ink">{f.specFields.map((s) => s.label).join(", ") || "—"}</dd>
                  <dt className="font-medium text-ink">Subtypes</dt><dd className="text-ink">{subtypes.join(", ") || "—"}</dd>
                </dl>
              </li>
            );
          })}
        </ul>
      </section>
      <section>
        <h3 className="mb-2 font-semibold text-ink">Relationship kinds</h3>
        <ul className="flex flex-wrap gap-2">{LINK_KINDS.map((k) => <li key={k} className="rounded-full border border-paper-line bg-white px-3 py-1 text-sm text-ink">{k.replace(/_/g, " ")} <span className="text-ink-soft">{view.model.links.filter((l) => l.kind === k).length}</span></li>)}</ul>
      </section>
      <section>
        <h3 className="mb-2 font-semibold text-ink">Stores: logical vs physical</h3>
        <div className="overflow-x-auto rounded-xl border border-paper-line bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-paper text-xs uppercase tracking-wide text-ink-soft"><tr><th scope="col" className="px-3 py-2">Store</th><th scope="col" className="px-3 py-2">Holds</th><th scope="col" className="px-3 py-2">Items</th><th scope="col" className="px-3 py-2">Stored in</th></tr></thead>
            <tbody>{view.stores.map((s) => <tr key={s.id} className="border-t border-paper-line"><td className="px-3 py-2 font-medium text-ink">{s.label}</td><td className="px-3 py-2 text-ink">{s.holds}</td><td className="px-3 py-2 tabular-nums text-ink">{s.count}</td><td className="px-3 py-2 font-mono text-xs text-ink-soft">{s.physical}</td></tr>)}</tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// ------------------------------------------------------------------ import / export / templates
export function ImportExport() {
  const { reload } = useModel();
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<{ errors: string[]; diff: ModelDiff | null; empty: boolean } | null>(null);
  const [tpl, setTpl] = useState<{ count: number; preview: string[]; proposal: number | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const call = async <T,>(json: object) => {
    setBusy(true), setError(null), setMsg(null);
    try {
      return await api<T>("/api/model", { method: "POST", json });
    } catch (e) {
      setError(e);
      return null;
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-6">
      <Head title="Import, export & templates" intro="Keep the model in Git as YAML or JSON, bring changes back in with a preview first, and see what template updates would change." />
      <ErrorNote error={error} />
      {msg && <p className="text-sm font-medium text-tint-teal-ink" role="status">✓ {msg}</p>}
      <section className="rounded-2xl border border-paper-line bg-white p-5 shadow-card">
        <h3 className="font-semibold text-ink">Export</h3>
        <div className="mt-3 flex flex-wrap gap-3">
          <a href="/api/model?export=yaml" className="inline-flex min-h-[40px] items-center rounded-xl border border-brand/25 px-3.5 text-sm font-medium text-ink hover:bg-brand-soft">Download YAML</a>
          <a href="/api/model?export=json" className="inline-flex min-h-[40px] items-center rounded-xl border border-brand/25 px-3.5 text-sm font-medium text-ink hover:bg-brand-soft">Download JSON</a>
        </div>
      </section>
      <section className="rounded-2xl border border-paper-line bg-white p-5 shadow-card">
        <h3 className="font-semibold text-ink">Import</h3>
        <p className="text-sm text-ink-soft">Paste or choose a model file. You&apos;ll see exactly what changes before anything is applied; imported items come in as drafts.</p>
        <label className="mt-3 inline-flex min-h-[40px] cursor-pointer items-center rounded-xl border border-dashed border-paper-edge px-3.5 text-sm text-ink hover:bg-paper">
          Choose a file
          <input type="file" accept=".yaml,.yml,.json" className="sr-only" aria-label="Choose a model file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()), setPreview(null); }} />
        </label>
        {text.length > 200_000
          ? <p className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-paper-line bg-paper px-3 py-2 text-sm text-ink" role="status">Model file loaded ({(text.length / 1e6).toFixed(1)} MB, too large to show here).<button onClick={() => (setText(""), setPreview(null))} className="font-medium text-brand-deep hover:underline">Clear</button></p>
          : <div className="mt-3"><Field label="Model file contents" multiline value={text} onChange={(v) => (setText(v), setPreview(null))} /></div>}
        <div className="mt-3 flex gap-3">
          <Button variant="secondary" disabled={!text.trim() || busy} onClick={async () => setPreview(await call({ op: "import_preview", text }))}>Preview changes</Button>
          <Button variant="primary" disabled={!preview || !!preview.errors.length || preview.empty || busy} onClick={async () => { const r = await call({ op: "import_apply", text }); if (r) (setMsg("Imported. Review the changes, then approve."), setText(""), setPreview(null), await reload()); }}>Apply import</Button>
        </div>
        {preview && (
          <div className="mt-4">
            {preview.errors.length ? <ul className="list-disc space-y-1 pl-5 text-sm text-bad">{preview.errors.map((e) => <li key={e}>{e}</li>)}</ul> : preview.empty ? <p className="text-sm text-ink-soft">The file matches the current model.</p> : preview.diff && <DiffList diff={preview.diff} />}
          </div>
        )}
      </section>
      <section className="rounded-2xl border border-paper-line bg-white p-5 shadow-card">
        <h3 className="font-semibold text-ink">Template updates</h3>
        <p className="text-sm text-ink-soft">What the industry template and your Step 1 answers would add or change, for items nobody has edited. Edited items are never overwritten.</p>
        <div className="mt-3 flex gap-3">
          <Button variant="secondary" disabled={busy} onClick={async () => setTpl(await call({ op: "template_updates", create: false }))}>Check for updates</Button>
          {tpl && tpl.count > 0 && !tpl.proposal && <Button variant="primary" disabled={busy} onClick={async () => { const r = await call<{ proposal: number | null; count: number; preview: string[] }>({ op: "template_updates", create: true }); if (r) (setTpl(r), setMsg("Added to Suggested changes."), await reload()); }}>Suggest these changes</Button>}
        </div>
        {tpl && <div className="mt-3 text-sm text-ink">{tpl.count ? <ul className="list-disc pl-5">{tpl.preview.slice(0, 12).map((p) => <li key={p}>{p}</li>)}</ul> : "Up to date."}</div>}
      </section>
    </div>
  );
}
