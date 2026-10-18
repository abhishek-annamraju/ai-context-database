/**
 * Wis on the context database (Step 2). Wis explains items, points at gaps, and turns requests
 * into proposed changes. It never edits the model directly: every change lands in the
 * suggested-changes tray for a person to accept or reject. Claude when available, rules otherwise.
 */
import { z } from "zod";
import { claudeJson, llmAvailable } from "./ai/claude";
import type { ModelAction } from "./model/apply";
import { modelView, propose, type ModelView } from "./model/service";
import { familyOf, LINK_KINDS, type ContextItem, type ModelLinkKind } from "./model/types";
import { EMOTIONS, type Emotion, type WisMessage, type WisReply } from "./wis";

const FAMILY_WORDS: [RegExp, string][] = [
  [/^(document class|document type|doc(ument)?|class)$/, "document_class"], [/^(term|concept|word)$/, "concept"], [/^field$/, "field"],
  [/^(rule|policy|convention|exception)$/, "rule"], [/^(metric|measure|kpi|calculation)$/, "metric"], [/^entity$/, "entity"], [/^(process|lifecycle|workflow)$/, "process"], [/^role$/, "role"],
];
const familyFromWord = (w: string) => FAMILY_WORDS.find(([re]) => re.test(w.toLowerCase()))?.[1];
const clean = (s: string) => s.trim().replace(/^["“']|["”'.?!]$/g, "").trim();

/** The item a phrase refers to: by id, name, label or synonym; the longest match wins. */
export function findItem(items: ContextItem[], phrase: string): ContextItem | undefined {
  const p = phrase.toLowerCase().trim().replace(/^the\s+/, "");
  const exact = items.find((i) => i.id === p || i.name.toLowerCase() === p || i.label?.toLowerCase() === p || i.meaning?.synonyms?.some((s) => s.toLowerCase() === p));
  if (exact) return exact;
  let best: ContextItem | undefined, len = 0;
  for (const i of items) for (const n of [i.name, i.label, ...(i.meaning?.synonyms ?? [])]) {
    if (n && n.length > 2 && n.length > len && p.includes(n.toLowerCase())) (best = i), (len = n.length);
  }
  return best;
}

interface Plan { lead: string; emotion: Emotion; actions: ModelAction[]; suggestions: string[]; title?: string }

export function modelOffline(text: string, v: ModelView): Plan {
  const items = v.model.items.filter((i) => i.status !== "superseded");
  const t = text.trim();
  const low = t.toLowerCase();
  const gaps = v.readiness.findings.filter((f) => f.severity !== "info");
  const fixFor = (itemId?: string) => {
    const it = items.find((i) => i.id === itemId);
    if (!it) return null;
    if (it.ambiguity?.resolution === "open") return `${it.name} means ${it.ambiguity.alternatives[0]?.label.toLowerCase()}`;
    if (!it.owner) return `Owner of ${it.name} is ${(it.scope?.roles?.[0]) ?? "Operations Manager"}`;
    return `Explain ${it.name}`;
  };

  if (/^(what'?s missing|gaps?|what (do|should) i (fix|do)|is it ready|readiness|review|anything missing)/.test(low)) {
    if (!gaps.length) return { lead: `Nothing is blocking: ${v.readiness.covered} of ${v.readiness.total} questions are covered. When you're happy, press Review model.`, emotion: "reassured", actions: [], suggestions: [] };
    return {
      lead: `${gaps.length} ${gaps.length === 1 ? "thing needs" : "things need"} attention. The top ones:\n${gaps.slice(0, 3).map((g) => `• ${g.title}`).join("\n")}`,
      emotion: "analyzing", actions: [], suggestions: [...new Set(gaps.slice(0, 3).map((g) => fixFor(g.itemId)).filter(Boolean) as string[])],
    };
  }
  let m = low.match(/^(?:explain|what is|what's|whats|tell me about|why is|why do we have)\s+(.+?)\??$/);
  if (m) {
    const it = findItem(items, m[1]);
    if (!it) return { lead: `I couldn't find "${clean(m[1])}" in the model. Want me to add it as a term?`, emotion: "curious", actions: [], suggestions: [`Add term ${clean(m[1])}`] };
    const why = it.origins.map((o) => o.note).slice(0, 3).join("; ");
    const def = it.meaning?.definition ?? it.description ?? (it.spec?.formula ? `Formula: ${it.spec.formula}` : it.spec?.statement ? String(it.spec.statement) : "No definition yet.");
    const alts = it.ambiguity?.alternatives.length ? ` It has ${it.ambiguity.alternatives.length} meanings in play (${it.ambiguity.alternatives.map((a) => `${a.label}${a.status === "chosen" ? ", chosen" : a.status === "rejected" ? ", rejected" : ""}`).join("; ")}).` : "";
    return { lead: `${it.name} (${familyOf(it.family).singular.toLowerCase()}): ${def}${alts} Why it's here: ${why}.`, emotion: "explaining", actions: [], suggestions: it.ambiguity?.resolution === "open" ? [`${it.name} means ${it.ambiguity.alternatives[0].label.toLowerCase()}`] : [] };
  }
  m = t.match(/^add\s+(?:a\s+|an\s+|new\s+)?(document class|document type|document|doc|class|term|concept|field|rule|policy|convention|exception|metric|measure|kpi|entity|process|lifecycle|role)\s+(?:for\s+|called\s+|named\s+)?(.+?)(?:\s+(?:meaning|means|=|defined as)\s+(.+))?$/i);
  if (m) {
    const family = familyFromWord(m[1])!;
    const name = clean(m[2]);
    const def = m[3] ? clean(m[3]) : undefined;
    const item: ModelAction = { type: "add_item", item: { family, name: name[0].toUpperCase() + name.slice(1), ...(family === "concept" ? { meaning: def ? { definition: def } : undefined, subtype: "term" } : { description: def }), ...(family === "rule" ? { subtype: /policy/i.test(m[1]) ? "policy" : /exception/i.test(m[1]) ? "exception" : "rule", spec: def ? { statement: def } : undefined } : {}) } };
    return { lead: `I can add the ${familyOf(family).singular.toLowerCase()} "${name}".${def ? "" : " Add a definition when you can."}`, emotion: "encouraging", actions: [item], suggestions: [], title: `Add ${familyOf(family).singular.toLowerCase()} "${name}"` };
  }
  m = t.match(/^split\s+(.+?)\s+into\s+(.+?)\s+and\s+(.+)$/i);
  if (m) {
    const it = findItem(items, m[1]);
    if (it) return { lead: `I can split "${it.name}" into "${clean(m[2])}" and "${clean(m[3])}", keeping the original as the broader term.`, emotion: "creative", actions: [{ type: "split", id: it.id, into: [{ name: clean(m[2]) }, { name: clean(m[3]) }] }], suggestions: [], title: `Split "${it.name}"` };
  }
  m = t.match(/^merge\s+(.+?)\s+into\s+(.+)$/i);
  if (m) {
    const drop = findItem(items, m[1]), keep = findItem(items, m[2]);
    if (drop && keep) return { lead: `I can merge "${drop.name}" into "${keep.name}"; its names and links move over.`, emotion: "understanding", actions: [{ type: "merge", keep: keep.id, drop: drop.id }], suggestions: [], title: `Merge "${drop.name}" into "${keep.name}"` };
  }
  m = t.match(/^rename\s+(.+?)\s+to\s+(.+)$/i);
  if (m) {
    const it = findItem(items, m[1]);
    if (it) return { lead: `I can rename "${it.name}" to "${clean(m[2])}" and keep the old name as a synonym.`, emotion: "understanding", actions: [{ type: "update_item", id: it.id, patch: { name: clean(m[2]), meaning: { ...it.meaning, synonyms: [...new Set([...(it.meaning?.synonyms ?? []), it.name])] } } }], suggestions: [], title: `Rename "${it.name}"` };
  }
  m = t.match(/^(?:the\s+)?owner of\s+(.+?)\s+is\s+(.+)$/i) ?? t.match(/^(.+?)\s+is owned by\s+(.+)$/i);
  if (m) {
    const it = findItem(items, m[1]);
    if (it) return { lead: `I can make ${clean(m[2])} the owner of "${it.name}".`, emotion: "understanding", actions: [{ type: "set_owner", id: it.id, owner: clean(m[2]) }], suggestions: [], title: `Owner of "${it.name}"` };
  }
  m = t.match(/^(?:retire|deprecate|remove|delete|drop)\s+(.+)$/i);
  if (m) {
    const it = findItem(items, m[1]);
    if (it) return { lead: `I can mark "${it.name}" deprecated. It stays in history and can be restored.`, emotion: "considering", actions: [{ type: "set_status", id: it.id, status: "deprecated", reason: "Retired via Wis" }], suggestions: [], title: `Retire "${it.name}"` };
  }
  m = t.match(/^(.+?)\s+(?:depends on|derives from|is calculated from|uses)\s+(.+)$/i);
  if (m) {
    const a = findItem(items, m[1]), b = findItem(items, m[2]);
    if (a && b) return { lead: `I can record that "${a.name}" derives from "${b.name}".`, emotion: "analyzing", actions: [{ type: "link", src: a.id, dst: b.id, kind: "derives_from" }], suggestions: [], title: `"${a.name}" derives from "${b.name}"` };
  }
  m = t.match(/^(.+?)\s+(?:means|=|is defined as)\s+(.+)$/i);
  if (m) {
    const it = findItem(items, m[1]);
    if (it) {
      const want = clean(m[2]).toLowerCase();
      const alt = it.ambiguity?.alternatives.find((a) => a.label.toLowerCase() === want || want.includes(a.label.toLowerCase()) || a.label.toLowerCase().includes(want));
      if (alt) return { lead: `I can settle "${it.name}" as "${alt.label}". The other meanings stay on record.`, emotion: "understanding", actions: [{ type: "resolve", id: it.id, choose: alt.id }], suggestions: [], title: `"${it.name}" means "${alt.label}"` };
      return { lead: `I can set the definition of "${it.name}" to: ${clean(m[2])}.`, emotion: "understanding", actions: [{ type: "update_item", id: it.id, patch: { meaning: { ...it.meaning, definition: clean(m[2]) } } }], suggestions: [], title: `Define "${it.name}"` };
    }
  }
  return {
    lead: `I can explain any item, show what's missing, or propose changes. Try: "add a document class for well test reports", "split downtime into planned and unplanned", "owner of cost per foot is Finance".`,
    emotion: "curious", actions: [], suggestions: ["What's missing?", ...(items.find((i) => i.ambiguity?.resolution === "open") ? [`Explain ${items.find((i) => i.ambiguity?.resolution === "open")!.name}`] : [])],
  };
}

// ------------------------------------------------------------------ Claude
const Act = z.object({
  type: z.enum(["add_item", "update_definition", "set_owner", "resolve", "split", "merge", "rename", "retire", "link"]),
  id: z.string().nullable().describe("Target item id (existing). For merge: the item to keep."),
  family: z.string().nullable().describe("add_item: concept | document_class | entity | field | rule | metric | process | role"),
  name: z.string().nullable().describe("add_item / rename: the name"),
  definition: z.string().nullable().describe("add_item / update_definition: the definition"),
  owner: z.string().nullable(),
  choose: z.string().nullable().describe("resolve: the alternative id to choose"),
  into: z.array(z.string()).nullable().describe("split: the new names"),
  other_id: z.string().nullable().describe("merge: the item to drop; link: the target"),
  kind: z.string().nullable().describe(`link: one of ${LINK_KINDS.join(", ")}`),
});
const Out = z.object({
  reply: z.string().describe("Wis's message: at most three short sentences. Say that changes are proposals the person reviews."),
  emotion: z.enum(EMOTIONS),
  actions: z.array(Act),
  suggestions: z.array(z.string()).describe("Up to three short follow-ups, phrased as instructions to Wis."),
});
const SYSTEM = `You are Wis, a small friendly guide in the AI Context Database app, helping a person review the context database in Step 2: concepts, document classes, entities, fields, rules, metrics, processes and roles, each with definitions, alternative meanings, owners and relationships. Explain items, point at gaps, and when asked for a change, express it as actions using only item ids from the prompt (or add_item for new ones). Never invent alternative ids. Changes are proposals the person accepts or rejects; say so. Pick the emotion that fits: explaining, analyzing, understanding, encouraging, creative, considering, curious, celebrating.`;

function toAction(a: z.infer<typeof Act>, items: ContextItem[]): ModelAction | null {
  const it = a.id ? items.find((i) => i.id === a.id) : undefined;
  switch (a.type) {
    case "add_item": return a.family && a.name ? { type: "add_item", item: { family: a.family, name: a.name, ...(a.family === "concept" ? { meaning: a.definition ? { definition: a.definition } : undefined } : { description: a.definition ?? undefined }) } } : null;
    case "update_definition": return it && a.definition ? { type: "update_item", id: it.id, patch: { meaning: { ...it.meaning, definition: a.definition } } } : null;
    case "set_owner": return it && a.owner ? { type: "set_owner", id: it.id, owner: a.owner } : null;
    case "resolve": return it && a.choose ? { type: "resolve", id: it.id, choose: a.choose } : null;
    case "split": return it && a.into && a.into.length >= 2 ? { type: "split", id: it.id, into: a.into.map((name) => ({ name })) } : null;
    case "merge": return it && a.other_id ? { type: "merge", keep: it.id, drop: a.other_id } : null;
    case "rename": return it && a.name ? { type: "update_item", id: it.id, patch: { name: a.name } } : null;
    case "retire": return it ? { type: "set_status", id: it.id, status: "deprecated", reason: "Retired via Wis" } : null;
    case "link": return it && a.other_id && (LINK_KINDS as readonly string[]).includes(a.kind ?? "") ? { type: "link", src: it.id, dst: a.other_id, kind: a.kind as ModelLinkKind } : null;
  }
}

export async function wisModel(uid: string, history: WisMessage[]): Promise<WisReply & { proposals: number }> {
  const v = await modelView(uid);
  const items = v.model.items.filter((i) => i.status !== "superseded");
  const last = history.filter((m) => m.role === "user").at(-1)?.text ?? "";
  let plan: Plan | null = null;
  if (llmAvailable()) {
    try {
      const listing = items.map((i) => `${i.id} | ${i.family} | ${i.name}${i.owner ? ` | owner ${i.owner}` : ""}${i.meaning?.definition ? ` | ${i.meaning.definition.slice(0, 90)}` : ""}${i.ambiguity ? ` | ${i.ambiguity.resolution}: ${i.ambiguity.alternatives.map((a) => `${a.id}=${a.label}`).join(", ")}` : ""}`).join("\n");
      const gaps = v.readiness.findings.filter((f) => f.severity !== "info").slice(0, 8).map((f) => `${f.severity}: ${f.title}`).join("\n");
      const transcript = history.slice(-10).map((m) => `${m.role === "user" ? "Person" : "Wis"}: ${m.text}`).join("\n");
      const r = await claudeJson({ purpose: "wis_model", userId: uid, schema: Out, system: SYSTEM, prompt: `Industry: ${v.company} (${v.domain}). Questions: ${v.questions.join(" | ") || "none"}\n\nModel items:\n${listing}\n\nOpen issues:\n${gaps || "none"}\n\nConversation:\n${transcript}\n\nReply as Wis to the person's last message.`, maxTokens: 3000 });
      plan = { lead: r.reply, emotion: r.emotion, actions: r.actions.map((a) => toAction(a, items)).filter((a): a is ModelAction => !!a), suggestions: r.suggestions.slice(0, 3), title: r.reply.slice(0, 80) };
    } catch {
      plan = null;
    }
  }
  plan ??= modelOffline(last, v);
  let proposals = 0;
  let text = plan.lead;
  if (plan.actions.length) {
    await propose(uid, "wis", plan.title ?? "Wis suggestion", `From your message: "${last.slice(0, 200)}"`, plan.actions);
    proposals = 1;
    text += "\nIt's in Suggested changes for you to accept or reject.";
  }
  return { messages: [{ role: "wis", text, emotion: plan.emotion }], suggestions: plan.suggestions, proposals };
}
