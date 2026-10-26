import { z } from "zod";
import { handle } from "@/lib/http";
import { createGuest, currentUser, HttpError, startSession } from "@/lib/auth/session";
import { claudeJson, llmAvailable } from "@/lib/ai/claude";
import { DATA } from "@/lib/demos/revenue/data";
import { buildRevenueKB } from "@/lib/demos/revenue/kb";
import { answer, ask, makeCtx } from "@/lib/demos/revenue/offlineCompiler";
import { QUESTIONS } from "@/lib/demos/revenue/questions";
import { ROLES, VIEWERS } from "@/lib/demos/revenue/roles";
import { SKILLS, runSkill } from "@/lib/demos/revenue/skills";

export const dynamic = "force-dynamic";

const Rule = z.object({ id: z.string().max(10), key: z.literal("arr"), value: z.enum(["finance", "sales"]), text: z.string().max(200), approvedBy: z.string().max(100), date: z.string().max(10), from: z.string().max(200) });
const Body = z.object({
  kind: z.enum(["skill", "question", "typed"]),
  id: z.string().max(40),
  text: z.string().max(300).optional(),
  role: z.enum(ROLES as [string, ...string[]]),
  rules: z.array(Rule).max(3),
});
const Out = z.object({ lines: z.array(z.string()) });

let kb: ReturnType<typeof buildRevenueKB> | null = null;
const numbers = (s: string) => s.match(/\d[\d,.]*%?/g) ?? [];

/**
 * Live AI for /revenue-gtm-demo: the offline answer is worked out first, exactly as in the browser;
 * the model only rewords each line for the reader. A reworded line that drops or changes a number
 * is thrown away and the offline line is kept, so facts and citations never change. Passages were
 * scrubbed of personal details when the knowledge base was built, and claudeJson scrubs again.
 * Metered and capped per person like every other AI call (guests get a session for that).
 */
export const POST = handle(async (req: Request) => {
  if (!llmAvailable()) throw new HttpError(503, "Live AI is not configured.");
  const b = Body.parse(await req.json());
  let u = await currentUser();
  if (!u) { u = await createGuest(); await startSession(u); }
  kb ??= buildRevenueKB(DATA);
  const x = makeCtx(kb, b.rules, VIEWERS[b.role as keyof typeof VIEWERS]);
  const offline =
    b.kind === "skill" ? (SKILLS.some((s) => s.id === b.id) ? runSkill(x, b.id as (typeof SKILLS)[number]["id"], "grounded") : null)
      : b.kind === "question" ? (QUESTIONS.some((q) => q.id === b.id) ? answer(x, b.id, "grounded") : null)
        : b.text ? ask(x, b.text, "grounded") : null;
  if (!offline) throw new HttpError(400, "Unknown question or skill.");
  const out = await claudeJson({
    purpose: "revenue-demo.live", userId: u.id, schema: Out,
    system: "You reword a sales assistant's answer for the person reading it. Return exactly one line for each line given, in the same order. Keep every number, date, percentage, name and deal exactly as written. Do not add facts, advice or caveats. Short sentences. Plain words. No long dashes. Keep any \"I don't know\" as \"I don't know\".",
    prompt: `Reader: ${VIEWERS[b.role as keyof typeof VIEWERS].label}.\n${offline.lines.map((l, i) => `${i + 1}. ${l.text}`).join("\n")}`,
    maxTokens: 4000,
  });
  const lines = offline.lines.map((l, i) => {
    const t = out.lines[i]?.trim().replace(/^\d+\.\s*/, "").replace(/[—–]/g, ",");
    return t && numbers(l.text).every((n) => t.includes(n)) ? { ...l, text: t } : l;
  });
  return { ...offline, lines, engine: "live" };
});
