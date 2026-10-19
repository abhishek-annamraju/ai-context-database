/** The knowledge-graph explorer: start small, expand on purpose, collapse, follow a trail, never duplicate. */
import { describe, expect, it } from "vitest";
import { buildGraph, collapse, expand, expandLevel, hiddenNeighbours, isolated, neighbours, select, startAt, suggestions } from "@/lib/extract/explore";
import { markdownTables } from "@/lib/extract/kpis";
import type { Fragment, Link } from "@/lib/engine/types";

const frag = (id: string, type: Fragment["type"] = "definition"): Fragment => ({
  id, type, section: "s", subject: id, key: null, title: id.toUpperCase(), original_text: id, lean_text: id, use_lean: true, payload: {}, source_id: "doc1",
  source_span: null, owner: "o", trust_grade: "A", confidence: 1, scope: null, valid_from: null, valid_to: null, version: 1, status: "active", established: 0, fresh: 0, tier: "on_probation", use_count: 0, last_used_at: null,
});
const L = (src: string, dst: string, kind: Link["kind"]): Link => ({ src, dst, kind, strength: 1 });

// A hub with 12 neighbours, a conflict pair, a chain hub → a1 → a2, and one isolated item.
const hubN = Array.from({ length: 12 }, (_, i) => `n${i}`);
const fragments = [frag("hub"), frag("a1"), frag("a2", "rule"), frag("lonely"), frag("c1"), frag("c2"), ...hubN.map((x) => frag(x))];
const links = [...hubN.map((x) => L("hub", x, "co_used")), L("hub", "a1", "derived_from"), L("a1", "a2", "applies_to"), L("c1", "c2", "conflicts_with"), L("hub", "c1", "defines")];
const g = buildGraph(fragments, links);

describe("knowledge explorer", () => {
  it("starts from one item with a capped first level, conflicts and dependencies first", () => {
    const s = startAt(g, "hub", 8);
    expect(s.center).toBe("hub");
    expect(s.visible.length).toBe(9);
    expect(s.visible.slice(1, 3)).toEqual(["a1", "c1"]);
    expect(hiddenNeighbours(g, s, "hub").length).toBe(14 - 8);
    expect(neighbours(g, "c1")[0].kind).toBe("conflicts_with");
  });
  it("expands deliberately, keeps existing nodes where they were, and never draws a node twice", () => {
    const s = startAt(g, "hub", 8);
    const before = { ...s.pos };
    const t = expand(g, s, "a1");
    expect(t.visible).toContain("a2");
    for (const [id, p] of Object.entries(before)) expect(t.pos[id]).toEqual(p);
    const u = expand(g, expand(g, t, "hub", { cap: 50 }), "hub", { cap: 50 });
    expect(new Set(u.visible).size).toBe(u.visible.length);
    expect(u.visible.length).toBe(fragments.length - 1 - 1);
    // New nodes don't land on top of each other.
    const ps = u.visible.map((id) => u.pos[id]);
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) expect(Math.hypot(ps[i].x - ps[j].x, ps[i].y - ps[j].y)).toBeGreaterThan(40);
  });
  it("collapses a branch but keeps what the centre, selection or trail still needs", () => {
    let s = expand(g, startAt(g, "hub", 8), "a1");
    expect(s.visible).toContain("a2");
    s = collapse(s, "a1");
    expect(s.visible).not.toContain("a2");
    expect(s.visible).toContain("a1");
    s = select(g, expand(g, s, "a1"), "a1");
    s = select(g, s, "a2");
    expect(collapse(s, "a1").visible).toContain("a2");
  });
  it("keeps a trail only along real links, and going back shortens it", () => {
    let s = expand(g, startAt(g, "hub", 8), "a1");
    s = select(g, s, "a1");
    s = select(g, s, "a2");
    expect(s.trail).toEqual(["hub", "a1", "a2"]);
    s = select(g, s, "a1");
    expect(s.trail).toEqual(["hub", "a1"]);
    s = select(g, s, "lonely");
    expect(s.trail).toEqual(["lonely"]);
  });
  it("one more level expands each visible neighbour", () => {
    const s = expandLevel(g, startAt(g, "hub", 8), "hub");
    expect(s.visible).toContain("a2");
    expect(s.visible).toContain("c2");
  });
  it("suggestions and isolated items come from the data only", () => {
    const sg = suggestions(g);
    expect(sg.conflicts.sort()).toEqual(["c1", "c2"]);
    expect(sg.connected[0]).toBe("hub");
    expect(isolated(g)).toEqual(["lonely"]);
  });
  it("source documents and database items are optional derived layers", () => {
    const g2 = buildGraph(fragments, links, { documents: [{ id: "doc1", title: "Doc one" }], filing: { a1: { id: "metric.x", name: "X" } } });
    expect(g2.nodes.get("doc:doc1")?.kind).toBe("document");
    expect(g2.edges.filter((e) => e.kind === "from_document").length).toBe(fragments.length);
    expect(g2.edges.some((e) => e.kind === "filed_under" && e.dst === "item:metric.x")).toBe(true);
    expect(isolated(g2)).toEqual(["lonely"]);
  });
  it("finds markdown tables with their rows and columns", () => {
    expect(markdownTables("intro\n| a | b | c |\n|---|---|---|\n| 1 | 2 | 3 |\n| 4 | 5 | 6 |\n\ntext")).toEqual([{ rows: 2, columns: 3 }]);
    expect(markdownTables("no tables | here")).toEqual([]);
  });
});
