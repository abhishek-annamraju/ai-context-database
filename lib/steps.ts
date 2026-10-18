export const STEPS = [
  { n: 1, slug: "intent", title: "Discover what you need", short: "Discover" },
  { n: 2, slug: "model", title: "Context database", short: "Context database" },
  { n: 3, slug: "sources", title: "Connect sources & see what's inside", short: "Sources" },
  { n: 4, slug: "context", title: "Tag & extract information", short: "Tag & extract" },
  { n: 5, slug: "messiness", title: "Messiness & root causes", short: "Messiness & RCA" },
  { n: 6, slug: "health", title: "Context health check", short: "Health check" },
  { n: 7, slug: "ask", title: "Retrieval & answer", short: "Retrieval & answer" },
  { n: 8, slug: "learn", title: "Learning & memory", short: "Learning & memory" },
  { n: 9, slug: "launch", title: "Review & launch", short: "Review & launch" },
] as const;

/** Old step addresses, now tabs inside a merged step. Links and bookmarks keep working. */
export const MOVED: Record<string, string> = {
  "/steps/retrieval": "/steps/ask?tab=retrieval",
  "/steps/answer": "/steps/ask?tab=answer",
  "/steps/learning": "/steps/learn?tab=feedback",
  "/steps/memory": "/steps/learn?tab=memory",
};
