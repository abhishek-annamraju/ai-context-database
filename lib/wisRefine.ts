/**
 * Wis refines the Step 1 profile: small, checked edits to the intent state that the
 * person asks for in chat ("add a question…", "downtime means…", "drop safety").
 * Pure, so the server can describe an edit and the browser can apply the same one.
 */
import type { DomainPack } from "./content";
import * as I from "./engine/intent";
import type { Emotion, WisMessage } from "./wis";

export type RefineAction =
  | { type: "add_question"; text: string }
  | { type: "remove_question"; text: string }
  | { type: "add_area"; id: string }
  | { type: "remove_area"; id: string }
  | { type: "pin"; term: string; option: string }
  | { type: "add_persona"; name: string };

const words = (s: string) => (s.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => w.length > 2 && !STOP.has(w));
const STOP = new Set(["the", "and", "for", "our", "are", "was", "with", "that", "this", "what", "how", "many", "much", "which", "does", "did", "each", "per", "add", "remove", "drop", "question", "area", "means", "mean", "should", "only"]);
const overlap = (a: string, b: string) => {
  const A = new Set(words(a));
  const B = words(b);
  return B.length ? B.filter((w) => A.has(w)).length / B.length : 0;
};
/** How well a message and a phrase match, whichever way round covers more. */
const match = (msg: string, phrase: string) => Math.max(overlap(msg, phrase), overlap(phrase, msg));
const best = <T,>(xs: T[], score: (x: T) => number, min: number): T | null => {
  let top: T | null = null;
  let s = min;
  for (const x of xs) if (score(x) > s) (top = x), (s = score(x));
  return top;
};

/** Every question in the profile: picked cards plus the person's own. */
const profileQuestions = (pack: DomainPack, st: I.IntentState) => I.confirmedQuestions(pack, st).map((q) => q.text);

/** Apply edits, skipping any that don't fit the pack. Returns what changed, in words. */
export function applyActions(pack: DomainPack, st: I.IntentState, actions: RefineAction[]): { state: I.IntentState; done: string[] } {
  let s = st;
  const done: string[] = [];
  for (const a of actions) {
    try {
      if (a.type === "add_question" && a.text.trim() && !profileQuestions(pack, s).includes(a.text.trim())) {
        const card = pack.candidate_questions.find((c) => c.text.toLowerCase() === a.text.trim().toLowerCase());
        s = card ? I.swipe(pack, s, card.id, "yes") : I.addQuestion(pack, s, a.text);
        done.push(`Added the question "${card?.text ?? a.text.trim()}"`);
      } else if (a.type === "remove_question") {
        const card = pack.candidate_questions.find((c) => c.text === a.text && I.isSelected(s, c.id));
        if (card) s = I.toggleQuestion(pack, s, card.id);
        else if (s.seeds.includes(a.text)) s = I.removeQuestion(pack, s, a.text);
        else continue;
        done.push(`Removed the question "${a.text}"`);
      } else if (a.type === "add_area" || a.type === "remove_area") {
        const sd = pack.subdomains?.find((x) => x.id === a.id);
        const cur = s.subdomains ?? [];
        if (!sd || cur.includes(a.id) === (a.type === "add_area")) continue;
        s = I.setSubdomains(pack, s, a.type === "add_area" ? [...cur, a.id] : cur.filter((x) => x !== a.id));
        done.push(`${a.type === "add_area" ? "Added" : "Removed"} the focus area ${sd.label}`);
      } else if (a.type === "pin") {
        const o = pack.ambiguous_terms.find((x) => x.term === a.term)?.options.find((x) => x.id === a.option);
        if (!o || s.pinned[a.term] === a.option) continue;
        s = I.pin(pack, s, a.term, a.option);
        done.push(`Set ${a.term} = ${o.label.toLowerCase()}`);
      } else if (a.type === "add_persona" && a.name.trim()) {
        s = I.addPersona(s, a.name.trim());
        done.push(`Added ${a.name.trim()} to who's asking`);
      }
    } catch {
      /* an edit that doesn't fit the pack is skipped */
    }
  }
  return { state: s, done };
}

/** What would make the profile sharper, as things the person can tap. */
export function refineSuggestions(pack: DomainPack, st: I.IntentState): string[] {
  const out: string[] = [];
  for (const term of st.unresolved ?? []) {
    const a = pack.ambiguous_terms.find((x) => x.term === term);
    if (a) out.push(`${cap(term)} means ${a.options[0].label.toLowerCase()}`);
  }
  if (profileQuestions(pack, st).length < 4) {
    const q = I.questionsFor(pack, st).find((c) => !I.isSelected(st, c.id));
    if (q) out.push(`Add question: ${q.text}`);
  }
  const area = pack.subdomains?.find((x) => !(st.subdomains ?? []).includes(x.id));
  if (area) out.push(`Add area: ${area.label}`);
  return out.slice(0, 3);
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The offline refiner: understands a handful of phrasings. Null when the message isn't an edit. */
export function refineOffline(text: string, pack: DomainPack, st: I.IntentState): { lead: string; emotion: Emotion; actions: RefineAction[]; suggestions: string[] } | null {
  const raw = text.trim();
  const t = raw.toLowerCase();
  const areas = pack.subdomains ?? [];
  const areaIn = (pool = areas) => best(pool, (a) => overlap(t, a.label), 0.3);

  if (/\b(what (should|do|can) i do|help|what can you do|how does this work|what is this)\b/.test(t))
    return { lead: "This is your profile. Tell me what to change in your own words, like \"add a question about…\", \"drop an area\", or \"downtime means…\". Or ask me what's missing.", emotion: "explaining", actions: [], suggestions: ["What's missing?", ...refineSuggestions(pack, st).slice(0, 2)] };

  // Add a question: "add question: …", "also ask …", "I also want to know …"
  const addQ = raw.match(/^(?:please\s+)?(?:add(?:\s+a)?\s+question|also\s+ask|ask\s+also|i\s+also\s+want\s+to\s+know|track)\s*[:\-]?\s*(.{6,})$/i);
  if (addQ) return { lead: "Good one, adding it.", emotion: "encouraging", actions: [{ type: "add_question", text: addQ[1].trim().replace(/^["“]|["”]$/g, "") }], suggestions: [] };

  // Remove a question or an area.
  if (/\b(remove|drop|delete|don'?t need|no longer|take out|get rid of)\b/.test(t)) {
    const q = best(profileQuestions(pack, st), (x) => match(t, x), 0.5);
    if (q) return { lead: "Okay, taking that one out.", emotion: "understanding", actions: [{ type: "remove_question", text: q }], suggestions: [] };
    const a = areaIn(areas.filter((x) => (st.subdomains ?? []).includes(x.id)));
    if (a) return { lead: `Sure, dropping ${a.label}.`, emotion: "understanding", actions: [{ type: "remove_area", id: a.id }], suggestions: [] };
  }

  // Pin a meaning: "downtime means only unplanned breakdowns".
  const amb = pack.ambiguous_terms.find((a) => t.includes(a.term.toLowerCase()));
  if (amb && /\b(means?|should|is|=|counts?|includes?|excludes?|defined?|definition)\b/.test(t)) {
    const rest = t.replace(amb.term.toLowerCase(), " ");
    const o = best(amb.options, (x) => match(rest, `${x.label} ${x.definition}`) + overlap(rest, x.label), 0.2);
    if (o) return { lead: `Got it, pinning what ${amb.term} means for your team.`, emotion: "understanding", actions: [{ type: "pin", term: amb.term, option: o.id }], suggestions: [] };
    return { lead: `${cap(amb.term)} can mean a few things here. Which one?`, emotion: "considering", actions: [], suggestions: amb.options.slice(0, 3).map((x) => `${cap(amb.term)} means ${x.label.toLowerCase()}`) };
  }

  // Add an area: "add area: maintenance", "also cover safety".
  if (/\b(add|include|also|cover)\b/.test(t)) {
    const a = areaIn(areas.filter((x) => !(st.subdomains ?? []).includes(x.id)));
    if (a && !/\bquestion\b/.test(t)) return { lead: `Adding ${a.label} to your focus areas.`, emotion: "excited", actions: [{ type: "add_area", id: a.id }], suggestions: [] };
  }

  // Add a role: "add role: drilling engineer", "I'm a finance analyst".
  const role = raw.match(/^(?:add\s+(?:a\s+|the\s+)?(?:role|persona)\s*[:\-]?\s*|i'?m\s+an?\s+|i\s+am\s+an?\s+)(.{3,40})$/i);
  if (role) return { lead: "Nice to meet you properly!", emotion: "happy", actions: [{ type: "add_persona", name: cap(role[1].trim().replace(/[.!]$/, "")) }], suggestions: [] };

  // Review: "what's missing?", "how can I make this better?"
  if (/\b(missing|improve|better|refine|suggest|what else|review|sharpen|anything else)\b/.test(t)) {
    const sug = refineSuggestions(pack, st);
    return sug.length
      ? { lead: `Here's what would sharpen it: ${sug.length === 1 ? "one thing" : `${sug.length} things`}. Tap one, or tell me in your own words.`, emotion: "analyzing", actions: [], suggestions: sug }
      : { lead: "It already looks sharp to me. When you're happy, press Looks good at the top.", emotion: "reassured", actions: [], suggestions: [] };
  }
  return null;
}

/** Wis's message after edits: what changed, or why nothing did. */
export function refineReply(lead: string, emotion: Emotion, done: string[], tried: number): WisMessage {
  if (!tried) return { role: "wis", text: lead, emotion };
  if (!done.length) return { role: "wis", text: "That's already in your profile, so nothing changed.", emotion: "winking" };
  return { role: "wis", text: `${lead}\n${done.map((d) => `✓ ${d}`).join("\n")}`, emotion: done.length > 1 ? "celebrating" : emotion };
}
