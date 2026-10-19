/**
 * The "Why this step?" tour: for the Overview and each step, a badge, a headline, three things it
 * does, and how this context-first approach compares with a conventional retrieval-first (RAG)
 * workflow. The comparison is about approach, not a claim that every RAG system lacks something.
 */
import type { StepSlug } from "./journey";

export interface StepWhy {
  /** For the dialog's accessible name ("Why <title>?"). */
  title: string;
  emoji: string;
  badge: string;
  headline: string;
  does: [string, string][];
  rag: string;
  here: string;
}

export const STEP_WHY: Record<StepSlug | "overview", StepWhy> = {
  overview: {
    title: "a context database", emoji: "🧠",
    badge: "Journey towards reliable and accurate analytics for enterprises",
    headline: "AI needs context, not just content.",
    does: [["🌍", "Learns your domain"], ["🎯", "Understands your needs"], ["🧠", "Prepares knowledge for AI"]],
    rag: "Finds information relevant to your query.",
    here: "Builds knowledge around your needs, domain, and data.",
  },
  intent: {
    title: "Discover what you need", emoji: "🎯",
    badge: "Start With You",
    headline: "Start with what matters to your business.",
    does: [["🌍", "Learns about your domain"], ["💡", "Understands what matters to you"], ["🔍", "Discovers what you need to know"]],
    rag: "Starts with available data.",
    here: "Starts with your needs and priorities.",
  },
  model: {
    title: "Context database", emoji: "🗂️",
    badge: "Structure Your AI's Knowledge",
    headline: "Give every piece of knowledge its place.",
    does: [["🏗️", "Builds a foundational structure"], ["🗂️", "Organizes knowledge into categories"], ["🔗", "Connects concepts, rules, and relationships"]],
    rag: "Organizes information primarily for retrieval.",
    here: "Structures knowledge around your business domain and needs.",
  },
  sources: {
    title: "Connect sources", emoji: "🔌",
    badge: "Bring Your Data Together",
    headline: "Connect your knowledge to real evidence.",
    does: [["🗄️", "Connects your databases"], ["📄", "Brings in your documents"], ["🔗", "Links your sources to business context"]],
    rag: "Searches your sources for relevant passages.",
    here: "Connects your data and documents to what they mean for your business.",
  },
  context: {
    title: "Tag & extract information", emoji: "🏷️",
    badge: "Turn Data Into Knowledge",
    headline: "Find the information that matters to you.",
    // Extraction uses the AI when it's configured and rules offline, so this says "reads", not "with AI".
    does: [["📥", "Reads your connected sources"], ["✂️", "Extracts information relevant to your needs"], ["🏷️", "Tags and links knowledge to its context"]],
    rag: "Retrieves relevant passages when you ask.",
    here: "Extracts and organizes relevant knowledge before you ask.",
  },
  messiness: {
    title: "Messiness, health & readiness", emoji: "🩺",
    badge: "Catch Problems Early",
    headline: "Find the traps before they mislead your AI.",
    does: [["🧹", "Finds issues in your data"], ["⚔️", "Flags conflicting meanings"], ["🛠️", "Helps you define how issues are handled"]],
    rag: "Relevant information can still be stale, incomplete, or contradictory.",
    here: "Surfaces data issues and makes handling decisions explicit.",
  },
  ask: {
    title: "Retrieval & answer", emoji: "💡",
    badge: "Answers You Can Verify",
    headline: "Get answers grounded in your business context.",
    does: [["✨", "Retrieves the right context"], ["🧮", "Checks the answer logic"], ["📎", "Shows you supporting evidence"]],
    rag: "Relevant passages don't guarantee a correct answer.",
    here: "Uses your business context, data, and evidence to answer.",
  },
  learn: {
    title: "Learning & memory", emoji: "🔁",
    badge: "Keep Getting Better",
    headline: "Make every approved correction count.",
    does: [["👂", "Learns from your feedback"], ["✍️", "Captures your corrections"], ["♻️", "Reuses approved knowledge"]],
    rag: "Corrections may not update future retrievals automatically.",
    here: "Turns approved corrections into reusable knowledge.",
  },
  launch: {
    title: "Review & launch", emoji: "🚀",
    badge: "Ready With Confidence",
    headline: "Know what your AI knows before you launch.",
    does: [["🔎", "Reviews your extracted knowledge"], ["⚖️", "Highlights unresolved conflicts"], ["🚦", "Helps you assess launch readiness"]],
    rag: "Working search doesn't guarantee business readiness.",
    here: "Makes knowledge, conflicts, and ownership visible before launch.",
  },
};
