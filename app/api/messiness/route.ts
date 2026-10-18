import { z } from "zod";
import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { applyGapStrategy, messinessView } from "@/lib/services";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const u = await requireUser();
  return messinessView(u.id);
});

const Body = z.object({ op: z.literal("gap"), table: z.string().max(120), column: z.string().max(120), strategy: z.enum(["derive", "unknown_bucket", "exclude_disclose", "impute", "ask_owner"]) });

/** Turn the chosen way of handling a data gap into a rule in the context database. */
export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  const b = Body.parse(await req.json());
  return applyGapStrategy(u.id, b.table, b.column, b.strategy, u.name);
});
