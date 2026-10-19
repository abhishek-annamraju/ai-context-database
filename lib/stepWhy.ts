/**
 * The "Why this step?" tour: for the Overview and each step, a headline, a one-line why, three
 * things it does, and a three-way "versus" (plain RAG, other context tools, this step). Kept to a
 * few words each: the popup is visual first. "Other tools" means semantic layers, data catalogs,
 * text-to-SQL copilots and knowledge graphs, described by what they typically do.
 */
import type { StepSlug } from "./journey";

export interface StepWhy {
  title: string;
  emoji: string;
  headline: string;
  tagline: string;
  chips: [string, string][];
  vs: { rag: string; others: string; here: string };
}

export const STEP_WHY: Record<StepSlug | "overview", StepWhy> = {
  overview: {
    title: "a context database", emoji: "🧠",
    headline: "Meaning, not just data",
    tagline: "AI fails on meaning, not on SQL.",
    chips: [["📚", "Capture meaning"], ["🧹", "Fix the mess"], ["✅", "Answer right"]],
    vs: { rag: "Guesses meaning", others: "Partial pieces", here: "One governed brain" },
  },
  intent: {
    title: "Discover what you need", emoji: "🎯",
    headline: "Start from your questions",
    tagline: "Build only what your answers need.",
    chips: [["🏭", "Pick industry"], ["💬", "Your questions"], ["🔀", "Pin meanings"]],
    vs: { rag: "Indexes everything", others: "Table by table", here: "Question first" },
  },
  model: {
    title: "Context database", emoji: "🗂️",
    headline: "A home for meaning",
    tagline: "Terms, IDs, rules and metrics, connected.",
    chips: [["📖", "Terms"], ["🆔", "Entities"], ["📏", "Rules & metrics"]],
    vs: { rag: "Loose chunks", others: "Separate silos", here: "One linked model" },
  },
  sources: {
    title: "Connect sources", emoji: "🔌",
    headline: "See every source",
    tagline: "Data and documents, side by side.",
    chips: [["🏢", "Warehouse"], ["📁", "Drives"], ["💬", "Chat"]],
    vs: { rag: "One folder", others: "Metadata only", here: "Data + documents" },
  },
  context: {
    title: "Tag & extract information", emoji: "🏷️",
    headline: "Pull out what matters",
    tagline: "Rules, not paragraphs.",
    chips: [["✂️", "Typed pieces"], ["📍", "Traced to source"], ["🔗", "Linked"]],
    vs: { rag: "Cut-up chunks", others: "Typed by hand", here: "Typed & traced" },
  },
  messiness: {
    title: "Messiness, health & readiness", emoji: "🩺",
    headline: "Is it ready to answer?",
    tagline: "Catch the mess before it reaches answers.",
    chips: [["🧹", "Clean data"], ["⚔️", "Settle conflicts"], ["📈", "Readiness score"]],
    vs: { rag: "Blind to mess", others: "Rows, not meaning", here: "Mess → fix → ready" },
  },
  ask: {
    title: "Retrieval & answer", emoji: "💡",
    headline: "Right answer, or “I don't know”",
    tagline: "Every answer shows its proof.",
    chips: [["✨", "Lit-up context"], ["🧮", "Checked SQL"], ["🛑", "Honest abstain"]],
    vs: { rag: "Confident guesses", others: "Schema-only SQL", here: "Proven answers" },
  },
  learn: {
    title: "Learning & memory", emoji: "🔁",
    headline: "Smarter with every answer",
    tagline: "Corrections become approved rules.",
    chips: [["👎", "Feedback"], ["📜", "Learned rules"], ["🧠", "Memory tiers"]],
    vs: { rag: "Never learns", others: "Manual tickets", here: "Learns safely" },
  },
  launch: {
    title: "Review & launch", emoji: "🚀",
    headline: "Ready for real people",
    tagline: "One sign-off for what the AI knows.",
    chips: [["✅", "Approved"], ["⚖️", "No conflicts"], ["👤", "Owners"]],
    vs: { rag: "Demo-ready", others: "Separate reviews", here: "One sign-off" },
  },
};
