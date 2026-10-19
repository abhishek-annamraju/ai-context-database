/**
 * Wis, the guide who lives in the corner of every page. Each reply carries one of the
 * emotions from Wis's sprite sheet, so the face in the chat follows the conversation.
 * The offline brain here is rule-based; with an API key the route asks Claude instead
 * and keeps this as the fallback.
 */
import { STEPS } from "./steps";
import type { RefineAction } from "./wisRefine";

export const EMOTIONS = [
  "neutral", "happy", "excited", "curious", "thinking", "confused", "understanding", "surprised",
  "delighted", "laughing", "winking", "determined", "investigating", "analyzing", "focused", "creative",
  "concerned", "skeptical", "uncertain", "considering", "found_something", "explaining", "presenting", "celebrating",
  "empathetic", "encouraging", "reassured", "pointing", "oops", "sad", "tired", "sleepy",
] as const;
export type Emotion = (typeof EMOTIONS)[number];

export const emotionImage = (e: Emotion) => `/images/wis/${e}.webp`;
export const emotionLabel = (e: Emotion) => e.replace(/_/g, " ");
export const isEmotion = (e: unknown): e is Emotion => typeof e === "string" && (EMOTIONS as readonly string[]).includes(e);

export interface WisTable { columns: string[]; rows: unknown[][]; more: number }
export interface WisMessage { role: "user" | "wis"; text: string; emotion?: Emotion; table?: WisTable; link?: { href: string; label: string } }
export interface WisReply { messages: WisMessage[]; suggestions: string[]; actions?: RefineAction[]; /** Model mode: how many proposals Wis just created. */ proposals?: number }

export interface WisContext {
  page: string;
  company: string;
  examples: string[];
}

/** What each page is for, in Wis's words. */
export const STEP_GUIDE: Record<string, string> = {
  intent: "Here you tell me what kind of business you run, which areas matter and what your team means by its trickiest words. Pick a world, choose a few areas, mark the questions you care about, then pin what each term means.",
  model: "This is your context database: the terms, document types, entities, fields, rules and metrics your AI needs, drafted from your industry and your Step 1 answers. Review each part, settle open meanings, then approve it.",
  sources: "This is the inventory: every table and document I can read, with how big it is and what it holds. Just look around, nothing to do but learn what's there.",
  messiness: "This is the check-up. The score at the top says how ready your context database is to answer, and what holds it back. I grouped the mess in your data and extraction into clusters and traced which tags it makes unreliable; resolve each issue yourself or let me apply my recommendation. When two documents define the same thing differently I flag the conflict in the health tab, and you decide which one wins or whether each team keeps its own.",
  context: "Press Extract and I'll read the documents and tag them: small pieces of information (definitions, rules, exceptions), each filed under the context database and linked to the tables it touches.",
  ask: "Ask a question and watch which fragments light up, then see the SQL, the checks and the answer, or a plain \"I don't know\" when the context can't support one.",
  learn: "Rate answers with thumbs up or down: a thumbs down with a hint becomes a correction you approve. Consolidation tidies memory into tiers, and the ladder shows accuracy climbing as documents are added.",
  launch: "The final check: is the context database approved, are conflicts resolved, have answers been tried? Then mark the workspace ready to launch.",
};

const stepOf = (page: string) => STEPS.find((s) => page === `/steps/${s.slug}`) ?? null;
const nextStep = (page: string) => {
  const s = stepOf(page);
  return s ? STEPS[STEPS.findIndex((x) => x.slug === s.slug) + 1] ?? null : STEPS[0];
};

/** Something you'd ask the database rather than ask Wis about the app. */
export function looksLikeDataQuestion(text: string): boolean {
  const t = text.trim().toLowerCase();
  if (t.length < 12) return false;
  if (/\b(you|wis|this (page|step|app)|step \d|next step|how does|what does .* mean|what happens|(should|do|can) i\b|help)\b/.test(t)) return false;
  return /^(what|which|how (many|much)|show|list|total|average|count|give me|top|who|when|where)\b/.test(t) || /\b(by|per|for|in) [a-z]+\b.*\?$/.test(t);
}

const pick = <T,>(xs: T[], seed: string) => xs[[...seed].reduce((s, c) => s + c.charCodeAt(0), 0) % xs.length];

/** The offline brain. Returns either a reply, or a question to run against the data. */
export function wisOffline(text: string, ctx: WisContext): { reply: WisMessage; suggestions: string[]; dataQuestion?: string } {
  const t = text.trim().toLowerCase();
  const step = stepOf(ctx.page);
  const next = nextStep(ctx.page);
  const ex = ctx.examples.slice(0, 2);
  const say = (emotion: Emotion, msg: string, suggestions: string[] = [], link?: WisMessage["link"]) => ({ reply: { role: "wis" as const, text: msg, emotion, link }, suggestions });

  if (!t) return say("curious", "I'm listening. Ask me about this page or about the data.", ex);
  if (/^(hi|hey|hello|yo|hiya|good (morning|afternoon|evening))\b/.test(t))
    return say("happy", `Hi! I'm Wis. I know ${ctx.company}'s data and the documents that explain it. Ask me what a step is for, or ask the data a question.`, ["What should I do here?", ...ex.slice(0, 1)]);
  if (/\b(thanks|thank you|thx|cheers|awesome|great job|nice)\b/.test(t))
    return say("delighted", "Happy to help! Ask me anything else whenever you like.", next ? [`What happens in ${next.short}?`] : []);
  if (/\b(joke|funny|laugh)\b/.test(t))
    return say("laughing", "Why did the query stop trusting the spreadsheet? It kept changing the definition of \"done\" without telling anyone.", ex.slice(0, 1));
  if (/^(bye|goodbye|see you|later|good night)\b/.test(t)) return say("sleepy", "See you soon. I'll keep the context warm.");
  if (/\b(tired|exhausted|long day)\b/.test(t)) return say("tired", "Same here, those duplicate reports are a lot. Take a breather, your progress is saved.");
  if (/\b(next|what now|then what|move on|after this)\b/.test(t)) {
    if (!next) return say("celebrating", "That's the whole journey! Head back to the overview to see everything together.", [], { href: "/", label: "Overview" });
    return say("pointing", `Next up is Step ${next.n}: ${next.title}. ${STEP_GUIDE[next.slug]}`, [], { href: `/steps/${next.slug}`, label: `Go to Step ${next.n}` });
  }
  if (/\b(what (should|do) i do|where am i|this (page|step)|what is this|explain|how does (this|it) work|what('?s| is) (this|here))\b/.test(t)) {
    if (!step) return say("explaining", `This is the overview. There are eight steps: tell me what you need, shape the context database, connect sources, tag and extract information, find the mess, check its health and how ready it is, ask and check, teach and remember, then review and launch. Start with Step 1.`, [], { href: "/steps/intent", label: "Start Step 1" });
    return say("explaining", `Step ${step.n}, ${step.title}. ${STEP_GUIDE[step.slug]}`, next ? [`What happens in ${next.short}?`] : []);
  }
  if (looksLikeDataQuestion(text)) return { ...say("investigating", "Let me look that up in the data…"), dataQuestion: text.trim() };
  if (/\b(wrong|broken|doesn'?t work|not working|bug|error|stuck|annoy|frustrat|hate|useless|confus)\w*/.test(t))
    return say("empathetic", `Sorry, that's frustrating. ${step ? STEP_GUIDE[step.slug] : "Start with Step 1 and I'll guide you."} If something really looks broken, the Feedback button at the top goes straight to the team.`, ["What should I do here?"]);
  // A step by number or by any part of its short name ("Retrieval & answer" -> "retrieval" or "answer").
  const about = STEPS.find((s) => new RegExp(`\\b(${[...s.short.toLowerCase().split(" & "), `step ${s.n}`].join("|")})\\b`).test(t));
  if (about) return say("presenting", `Step ${about.n}, ${about.title}. ${STEP_GUIDE[about.slug]}`, [], { href: `/steps/${about.slug}`, label: `Open Step ${about.n}` });
  if (/\b(what can you do|who are you|help|what are you)\b/.test(t))
    return say("explaining", `I'm Wis. I can explain any step, tell you what to do next, and answer questions about ${ctx.company}'s data using the context you've built. Try one of these.`, ex);
  if (/\b(context|fragment|memory|definition|glossary)\b/.test(t))
    return say("understanding", "Context is everything the schema doesn't say: what a word means here, which rows to ignore, which unit a column is in. I keep it as small fragments, so each question only carries the ones it needs.", ["What should I do here?"]);
  return say(pick<Emotion>(["curious", "considering"], t), `I'm not sure I follow. I can explain this page, point you to the next step, or answer a data question like "${ex[0] ?? "how many records are there?"}".`, ["What should I do here?", ...ex.slice(0, 1)]);
}

/** Turn an engine answer into Wis's words, with a face to match how it went. */
export function wisFromAnswer(a: { status: string; summary: string; sql: string | null; columns: string[]; rows: unknown[][]; error?: string; abstain?: { reason: string; did_you_mean: string[]; conflict?: unknown } }): { reply: WisMessage; suggestions: string[] } {
  const link = { href: "/steps/ask?tab=answer", label: "See checks in Step 6" };
  if (a.error) return { reply: { role: "wis", emotion: "oops", text: `Oops, the query hit an error: ${a.error}`, link }, suggestions: [] };
  if (a.status === "abstained") {
    const conflict = !!a.abstain?.conflict;
    return {
      reply: { role: "wis", emotion: conflict ? "concerned" : "uncertain", text: conflict ? `Two documents disagree on what this means, so I won't guess. ${a.abstain!.reason} Resolve it in Step 5 (health tab) and ask again.` : `I don't know, and I'd rather say so than guess. ${a.abstain?.reason ?? ""}`.trim(), link: conflict ? { href: "/steps/messiness?tab=health", label: "Resolve in Step 5" } : link },
      suggestions: (a.abstain?.did_you_mean ?? []).slice(0, 3),
    };
  }
  const empty = !a.rows.length;
  const rows = a.rows.slice(0, 5);
  return {
    reply: { role: "wis", emotion: empty ? "skeptical" : "found_something", text: empty ? `The query ran but returned no rows. ${a.summary}` : a.summary || "Here's what I found.", table: empty ? undefined : { columns: a.columns, rows, more: a.rows.length - rows.length }, link },
    suggestions: [],
  };
}
