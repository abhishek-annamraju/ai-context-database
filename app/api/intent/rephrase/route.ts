import { z } from "zod";
import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { loadPack } from "@/lib/content";
import { claudeJson, llmAvailable } from "@/lib/ai/claude";

const Body = z.object({ domain: z.string(), term: z.string(), seeds: z.array(z.string().max(500)).max(10) });
const Out = z.object({ question: z.string() });

/** The LLM only words the ambiguity question in the team's language; it never adds options. */
export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  const b = Body.parse(await req.json());
  const amb = loadPack(b.domain).ambiguous_terms.find((a) => a.term === b.term);
  if (!amb) return { question: null };
  if (!llmAvailable() || !b.seeds.length) return { question: amb.question, llm: false };
  const out = await claudeJson({
    purpose: "intent.rephrase", userId: u.id, schema: Out,
    system: "Rephrase a clarifying question so it uses the team's own wording. One sentence. Keep both options recognisable. Do not add options or facts.",
    prompt: `Question: ${amb.question}\nOptions: ${amb.options.map((o) => o.label).join(" / ")}\nTeam's questions: ${b.seeds.join(" | ")}`,
  });
  return { question: out.question, llm: true };
});
