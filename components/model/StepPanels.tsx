"use client";
/** The context database, as later steps see it: coverage (3), standards (4), gaps (6), entries used (7). */
import Link from "next/link";
import { useState } from "react";
import { Badge, Card, cx } from "@/components/ui";
import { useApi } from "@/lib/client/useApi";
import type { ModelCheck } from "@/lib/model/downstream";
import { familyOf } from "@/lib/model/types";

const itemHref = (id: string) => `/steps/model?item=${encodeURIComponent(id)}`;

export function ModelCoverage() {
  const { data } = useApi<{ rows: { id: string; name: string; family: string; required: boolean; systems: string[] }[]; filled: number; total: number } | null>("/api/model?coverage=1");
  const [open, setOpen] = useState(false);
  if (!data) return null;
  const empty = data.rows.filter((r) => !r.systems.length);
  return (
    <Card className="mb-6" title={<span>How your sources fill the context database <span className="text-sm font-normal text-ink-soft">· {data.filled} of {data.total} document classes, entities and fields have a source</span></span>}
      action={<button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="text-sm font-medium text-brand-deep hover:underline">{open ? "Hide" : "Show all"}</button>}>
      {empty.length > 0 && <p className="text-sm text-ink">Nothing supplies: {empty.slice(0, 8).map((r, i) => <span key={r.id}>{i ? ", " : ""}<Link href={itemHref(r.id)} className={cx("hover:underline", r.required ? "font-semibold text-bad" : "text-ink")}>{r.name}</Link></span>)}{empty.length > 8 ? ` and ${empty.length - 8} more` : ""}.</p>}
      {open && (
        <ul className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
          {data.rows.map((r) => <li key={r.id} className="flex gap-2"><span className={r.systems.length ? "text-tint-teal-ink" : "text-warn"} aria-hidden>{r.systems.length ? "✓" : "–"}</span><span><Link href={itemHref(r.id)} className="font-medium text-ink hover:underline">{r.name}</Link> <span className="text-ink-soft">({familyOf(r.family).singular.toLowerCase()})</span>: {r.systems.join(", ") || <span className="text-ink-soft">no source yet</span>}</span></li>)}
        </ul>
      )}
    </Card>
  );
}

export function ModelChecks() {
  const { data } = useApi<ModelCheck[]>("/api/model?checks=1");
  const [all, setAll] = useState(false);
  if (!data) return null;
  const main = data.filter((c) => c.check !== "unmapped");
  const unmapped = data.filter((c) => c.check === "unmapped");
  return (
    <Card className="mb-6" title={<span>Checked against your context database <span className="text-sm font-normal text-ink-soft">· ID patterns, units and field standards from Step 2</span></span>}>
      {main.length ? (
        <ul className="space-y-2">
          {main.map((c, i) => (
            <li key={i} className="flex flex-wrap items-start gap-2 text-sm">
              <Badge tone={c.severity === "high" ? "bad" : "warn"}>{c.check === "id_pattern" ? "ID pattern" : "unit"}</Badge>
              <span className="min-w-0 flex-1 text-ink"><code className="text-xs">{c.table}.{c.column}</code> {c.detail}</span>
              {c.item && <Link href={itemHref(c.item.id)} className="text-brand-deep hover:underline">{c.item.name} →</Link>}
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-tint-teal-ink">Every ID matches its pattern and no column uses a non-standard unit.</p>}
      {unmapped.length > 0 && (
        <div className="mt-3">
          <button onClick={() => setAll((a) => !a)} aria-expanded={all} className="text-sm font-medium text-brand-deep hover:underline">{all ? "Hide" : "Show"} {unmapped.reduce((n, c) => n + c.count, 0)} columns with no standard field</button>
          {all && <ul className="mt-2 space-y-1 text-sm text-ink">{unmapped.map((c) => <li key={c.table}><code className="text-xs">{c.table}</code>: {c.column}</li>)}</ul>}
        </div>
      )}
    </Card>
  );
}

export function ModelGaps({ gaps }: { gaps: { unfiled: { id: string; title: string; key: string | null }[]; empty: { id: string; name: string; family: string }[]; extracted: boolean } | null | undefined }) {
  if (!gaps) return null;
  return (
    <Card className="mt-6" title="Context vs. the context database">
      {!gaps.extracted ? <p className="text-sm text-ink-soft">Extract documents in Step 5 to compare what they say with the model.</p> : (
        <div className="grid gap-4 md:grid-cols-2 text-sm">
          <div>
            <div className="font-semibold text-ink">Fragments with no place in the model ({gaps.unfiled.length})</div>
            {gaps.unfiled.length ? <ul className="mt-1 list-disc pl-5 text-ink">{gaps.unfiled.slice(0, 8).map((f) => <li key={f.id}>{f.title} <code className="text-xs text-ink-soft">{f.key}</code></li>)}</ul> : <p className="text-tint-teal-ink">All filed.</p>}
            {gaps.unfiled.length > 0 && <Link href="/steps/model" className="mt-1 inline-block font-medium text-brand-deep hover:underline">Review the suggested additions in Step 2 →</Link>}
          </div>
          <div>
            <div className="font-semibold text-ink">Required model items no source states ({gaps.empty.length})</div>
            {gaps.empty.length ? <ul className="mt-1 list-disc pl-5">{gaps.empty.slice(0, 8).map((i) => <li key={i.id}><Link href={itemHref(i.id)} className="text-ink hover:underline">{i.name}</Link></li>)}</ul> : <p className="text-tint-teal-ink">Every required item has a source.</p>}
          </div>
        </div>
      )}
    </Card>
  );
}

export function ModelUsed({ items }: { items: { id: string; name: string }[] | undefined }) {
  if (!items?.length) return null;
  return <p className="mt-3 text-sm text-ink"><span className="font-medium">Model entries used: </span>{items.map((i, k) => <span key={i.id}>{k ? ", " : ""}<Link href={itemHref(i.id)} className="text-brand-deep hover:underline">{i.name}</Link></span>)}</p>;
}
