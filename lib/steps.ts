export const STEPS = [
  { n: 1, slug: "intent", title: "Discover what you need", short: "Discover" },
  { n: 2, slug: "sources", title: "Connect sources & see what's inside", short: "Sources" },
  { n: 3, slug: "messiness", title: "Messiness report", short: "Messiness" },
  { n: 4, slug: "context", title: "Context extraction", short: "Extraction" },
  { n: 5, slug: "health", title: "Context health check", short: "Health" },
  { n: 6, slug: "retrieval", title: "Query routing & retrieval", short: "Retrieval" },
  { n: 7, slug: "answer", title: "Answer, checks & “I don't know”", short: "Answer" },
  { n: 8, slug: "learning", title: "Feedback & learning", short: "Learning" },
  { n: 9, slug: "memory", title: "Memory tiers & proof", short: "Memory" },
] as const;
