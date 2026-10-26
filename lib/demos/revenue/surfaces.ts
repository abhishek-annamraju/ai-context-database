/**
 * One grounded answer, five places to read it: the web brief, a Slack card, an email, a phone
 * notification and a 30-second voice script. Same facts, different length. Every item keeps its
 * citations, and every "I don't know" survives on every surface (in the voice script it is said
 * as "I'm not sure").
 */
import type { Abstention, Answer, Line, LineKind } from "./answer";
import type { Cite } from "./kb";
import { day } from "./rules";
import type { View } from "./roles";
import type { SourceMeta } from "./types";

export type SurfaceId = "web" | "slack" | "email" | "mobile" | "voice";
export const SURFACES: { id: SurfaceId; label: string }[] = [
  { id: "web", label: "Web" }, { id: "slack", label: "Slack" }, { id: "email", label: "Email" }, { id: "mobile", label: "Mobile" }, { id: "voice", label: "Voice" },
];

export interface Item { text: string; kind: LineKind; cites: Cite[]; topic?: string }
export interface Surface {
  id: SurfaceId;
  title: string;
  items: Item[];
  chips: string[];
  /** Every "I don't know" in the answer, as shown on this surface. */
  abstentions: (Abstention & { text: string })[];
  subject?: string;
  push?: { title: string; body: string };
  table?: Answer["table"];
  footer?: { source: string; ref: string; date: string }[];
  /** Voice: the script, its word count and how long it takes to say. */
  script?: string;
  seconds?: number;
  /** How many passages back this surface up. */
  evidence: number;
}

/** The first sentences of a line that fit in `max` characters, cut on a word. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const sentences = text.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [text];
  let out = "";
  for (const s of sentences) { if ((out + s).trim().length > max) break; out += s; }
  if (out.trim()) return out.trim();
  return `${text.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

const rank = (l: Line) => (l.kind === "lead" ? 0 : l.kind === "abstain" ? 1 : l.kind === "risk" ? 2 : l.kind === "action" ? 3 : l.kind === "refusal" ? 0 : 4);
const item = (l: Line, max?: number): Item => ({ text: max ? clip(l.text, max) : l.text, kind: l.kind, cites: l.cites, topic: l.topic });
const unique = <T,>(xs: T[]) => [...new Set(xs)];

/** Pick up to n lines: the lead, every "I don't know", then risks and actions, in the answer's order. */
function pick(lines: Line[], n: number): Line[] {
  const order = lines.map((l, i) => ({ l, i })).sort((a, b) => rank(a.l) - rank(b.l) || a.i - b.i);
  const must = order.filter((o) => o.l.kind === "lead" || o.l.kind === "abstain" || o.l.kind === "refusal");
  const rest = order.filter((o) => !must.includes(o));
  return [...must, ...rest].slice(0, Math.max(n, must.length)).sort((a, b) => a.i - b.i).map((o) => o.l);
}

const notSure = (x: Abstention) => `I'm not sure here. ${x.missing} ${x.owner} (${x.team}) owns this.`;
const dontKnow = (x: Abstention) => `I don't know: ${x.missing} Owner: ${x.owner} (${x.team}).`;

export function toSurface(a: Answer, view: View, id: SurfaceId, sources: SourceMeta[]): Surface {
  const lines = view.lines, said = lines.filter((l) => l.kind !== "abstain");
  const chips = unique(lines.flatMap((l) => l.chips ?? []));
  const cites = (ls: { cites: Cite[] }[]) => unique(ls.flatMap((l) => l.cites.map((c) => c.passage))).length;
  const abst = view.abstentions.map((x) => ({ ...x, text: id === "voice" ? notSure(x) : dontKnow(x) }));
  const base = { id, title: a.title, chips, abstentions: abst };
  switch (id) {
    case "web": return { ...base, items: lines.map((l) => item(l)), table: a.table, evidence: cites(lines) };
    case "slack": {
      // 3 to 5 lines in all: the lead, the top risks, and every "I don't know".
      const room = Math.max(2, 5 - abst.length);
      return { ...base, chips: chips.slice(0, 4), items: pick(said, room).map((l) => item(l, 150)), evidence: cites(lines) };
    }
    case "email": {
      const used = unique(lines.flatMap((l) => l.cites.map((c) => c.passage)));
      const footer = used.map((p) => lines.flatMap((l) => l.cites).find((c) => c.passage === p)!).map((c) => ({ source: sources.find((s) => s.id === c.source)?.title ?? c.source, ref: c.ref, date: day(c.date) }));
      return { ...base, subject: clip(`${a.title}: ${lines[0]?.text ?? ""}`, 90), items: pick(said, 3).map((l) => item(l, 220)), table: a.table, footer, evidence: used.length };
    }
    case "mobile": {
      const lead = said.find((l) => l.kind === "lead" || l.kind === "refusal") ?? said[0];
      return { ...base, chips: chips.slice(0, 3), push: { title: "Revenue Context Assistant", body: clip(lead?.text ?? a.title, 110) }, items: pick(said.filter((l) => l !== lead), 3).map((l) => item(l, 110)), evidence: cites(lines) };
    }
    case "voice": {
      // About 2.5 words a second: keep it near 30 seconds, but never drop an "I'm not sure".
      const unsure = abst.map((x) => ({ text: x.text, kind: "abstain" as const, cites: x.cites, topic: x.topic }));
      const items: Item[] = [];
      let words = unsure.reduce((n, i) => n + i.text.split(/\s+/).length, 0);
      for (const i of pick(said, 4).map((l) => item(l, 160))) { const w = i.text.split(/\s+/).length; if (items.length && words + w > 80) break; items.push(i); words += w; }
      const all = [...items, ...unsure];
      const script = all.map((i) => i.text.replace(/[“”]/g, "")).join(" ");
      return { ...base, items: all, script, seconds: Math.round(script.split(/\s+/).length / 2.5), evidence: cites(all) };
    }
  }
}
