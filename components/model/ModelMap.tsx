"use client";
/**
 * The model map: the whole model at three zoom levels. First the families as clusters
 * (sized by how many items they hold, joined by how many links run between them), then
 * one family's most connected items, then one item's neighbourhood.
 */
import { useMemo, useState } from "react";
import { cx } from "@/components/ui";
import { FAMILIES, LINK_KINDS, familyOf } from "@/lib/model/types";
import { Graph, neighbourhood, type GEdge, type GNode } from "./Graph";
import { ItemChip } from "./profiles";
import { Field, Select, itemById, nameOf, useModel } from "./shared";

export function ModelMap({ focus }: { focus: string | null }) {
  const { view, go } = useModel();
  const [kind, setKind] = useState("all");
  const [q, setQ] = useState("");
  const live = useMemo(() => view.model.items.filter((i) => i.status !== "superseded"), [view]);
  const links = useMemo(() => view.model.links.filter((l) => kind === "all" || l.kind === kind), [view, kind]);
  const degree = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of links) for (const id of [l.src, l.dst]) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  }, [links]);
  const item = focus ? itemById(view, focus) : undefined;
  const family = focus && FAMILIES[focus] ? focus : null;
  const level = item ? "item" : family ? "family" : "model";

  const graph = useMemo((): { nodes: GNode[]; edges: GEdge[] } => {
    if (item) return neighbourhood(live, links, item.id, 30);
    if (family) {
      const top = live.filter((i) => i.family === family).sort((a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0)).slice(0, 24);
      const ids = new Set(top.map((i) => i.id));
      for (const l of links) { if (ids.size >= 48) break; if (ids.has(l.src) !== ids.has(l.dst)) ids.add(ids.has(l.src) ? l.dst : l.src); }
      const byId = new Map(live.map((i) => [i.id, i]));
      return {
        nodes: [...ids].filter((id) => byId.has(id)).map((id) => ({ id, label: byId.get(id)!.label ?? byId.get(id)!.name, family: byId.get(id)!.family, weight: degree.get(id) ?? 0 })),
        edges: links.filter((l) => ids.has(l.src) && ids.has(l.dst)).map((l) => ({ src: l.src, dst: l.dst, kind: l.kind })),
      };
    }
    const famOf = new Map(live.map((i) => [i.id, i.family]));
    const order = Object.keys(FAMILIES);
    const fams = [...new Set(live.map((i) => i.family))].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    // Links between two families, counted both ways: one line per pair.
    const between = new Map<string, number>();
    for (const l of links) {
      const a = famOf.get(l.src), b = famOf.get(l.dst);
      if (!a || !b || a === b) continue;
      const k = [a, b].sort((x, y) => order.indexOf(x) - order.indexOf(y)).join("|");
      between.set(k, (between.get(k) ?? 0) + 1);
    }
    return {
      nodes: fams.map((f) => { const n = live.filter((i) => i.family === f).length; return { id: `fam:${f}`, label: familyOf(f).label, family: f, size: 14 + Math.sqrt(n) * 1.5, sub: String(n) }; }),
      edges: [...between].map(([k, n]) => { const [a, b] = k.split("|"); return { src: `fam:${a}`, dst: `fam:${b}`, kind: `${n} links`, weight: Math.log2(n + 1), undirected: true }; }),
    };
  }, [item, family, live, links, degree]);

  const open = (id: string) => (id.startsWith("fam:") ? go({ view: "relationships", family: id.slice(4) }) : level === "item" && id === item?.id ? go({ item: id }) : go({ view: "relationships", family: id }));
  const hits = q.trim().length > 1 ? live.filter((i) => `${i.name} ${i.label ?? ""}`.toLowerCase().includes(q.toLowerCase())).slice(0, 8) : [];
  const top = [...degree].sort((a, b) => b[1] - a[1]).filter(([id]) => !family || itemById(view, id)?.family === family).slice(0, 8);

  return (
    <div className="space-y-5">
      <div>
        <nav aria-label="Map level" className="flex flex-wrap items-center gap-1 text-sm">
          <button onClick={() => go({ view: "relationships", family: null })} className={cx("rounded-lg px-2 py-1 font-medium hover:bg-brand-soft", level === "model" ? "text-ink" : "text-brand-deep")}>Whole model</button>
          {(family || item) && <><span aria-hidden className="text-ink-soft">›</span><button onClick={() => go({ view: "relationships", family: family ?? item!.family })} className={cx("rounded-lg px-2 py-1 font-medium hover:bg-brand-soft", level === "family" ? "text-ink" : "text-brand-deep")}>{familyOf(family ?? item!.family).label}</button></>}
          {item && <><span aria-hidden className="text-ink-soft">›</span><span className="px-2 py-1 font-medium text-ink">{item.name}</span></>}
        </nav>
        <h2 className="mt-1 font-serif text-2xl font-semibold text-ink">{level === "model" ? "Model map" : level === "family" ? `${familyOf(family!).label}: the most connected` : item!.name}</h2>
        <p className="text-sm text-ink-soft">{level === "model" ? `${live.length} items and ${view.model.links.length} relationships. Click a cluster to zoom in.` : level === "family" ? "The items with the most links, and what they link to. Click one to see its neighbourhood." : "Everything within two steps. Click a neighbour to move there, or open this item's profile."}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <div className="relative">
          <Field label="Find an item" value={q} onChange={setQ} placeholder="Type a name" />
          {hits.length > 0 && (
            <ul className="absolute z-20 mt-1 w-full rounded-xl border border-paper-line bg-white p-1 shadow-lift">
              {hits.map((h) => <li key={h.id}><button onClick={() => (setQ(""), go({ view: "relationships", family: h.id }))} className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-brand-soft"><span className="text-ink">{h.name}</span><span className="text-xs text-ink-soft">{familyOf(h.family).singular}</span></button></li>)}
            </ul>
          )}
        </div>
        <Select label="Relationship kind" value={kind} onChange={setKind} options={[{ value: "all", label: "All kinds" }, ...LINK_KINDS.map((k) => ({ value: k, label: k.replace(/_/g, " ") }))]} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <Graph key={`${level}:${focus}:${kind}`} arrange={level === "model" ? "ring" : "force"} nodes={graph.nodes} edges={graph.edges} center={item?.id} onOpen={open} label={level === "model" ? "Families of the model and the links between them" : `Graph of ${item?.name ?? familyOf(family!).label}`} height="h-[420px] sm:h-[540px]" />
        <aside className="space-y-4">
          {item ? (
            <>
              <button onClick={() => go({ item: item.id })} className="w-full rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-brand-deep">Open {item.name} →</button>
              {(["out", "in"] as const).map((dir) => {
                const ls = links.filter((l) => (dir === "out" ? l.src === item.id : l.dst === item.id));
                return (
                  <section key={dir} className="rounded-2xl border border-paper-line bg-white p-4">
                    <h3 className="text-sm font-semibold text-ink">{dir === "out" ? "It links to" : "Linked from"} ({ls.length})</h3>
                    <ul className="mt-2 space-y-1.5">{ls.slice(0, 12).map((l, i) => <li key={i} className="flex flex-wrap items-center gap-1.5 text-sm"><span className="text-xs text-ink-soft">{l.kind.replace(/_/g, " ")}</span><ItemChip id={dir === "out" ? l.dst : l.src} /></li>)}</ul>
                    {!ls.length && <p className="mt-1 text-sm text-ink-soft">None.</p>}
                  </section>
                );
              })}
            </>
          ) : (
            <section className="rounded-2xl border border-paper-line bg-white p-4">
              <h3 className="text-sm font-semibold text-ink">Most connected</h3>
              <ol className="mt-2 space-y-1.5">{top.map(([id, n]) => <li key={id} className="flex items-center justify-between gap-2 text-sm"><button onClick={() => go({ view: "relationships", family: id })} className="truncate text-left text-ink hover:underline">{nameOf(view, id)}</button><span className="shrink-0 text-xs text-ink-soft">{n} links</span></li>)}</ol>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
