import { z } from "zod";
import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { applyGapStrategy, messinessView, resolveIssue } from "@/lib/services";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const u = await requireUser();
  return messinessView(u.id);
});

const Body = z.discriminatedUnion("op", [
  z.object({ op: z.literal("gap"), table: z.string().max(120), column: z.string().max(120), strategy: z.enum(["derive", "unknown_bucket", "exclude_disclose", "impute", "ask_owner"]) }),
  /** Resolve any issue: a chosen strategy, or `ai: true` for Wis's recommendation. */
  z.object({ op: z.literal("resolve"), key: z.string().max(400), strategy: z.string().max(60).nullable().default(null), ai: z.boolean().default(false) }),
]);

/** Resolve an issue, or (older form) choose how a data gap is handled; either way it becomes a rule in the context database. */
export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  const b = Body.parse(await req.json());
  if (b.op === "resolve") return resolveIssue(u.id, b.key, b.strategy, u.name, b.ai);
  return applyGapStrategy(u.id, b.table, b.column, b.strategy, u.name);
});
