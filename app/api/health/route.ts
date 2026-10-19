import { z } from "zod";
import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { healthView, settleConflict, unresolveConflict } from "@/lib/services";

export const dynamic = "force-dynamic";

export const GET = handle(async () => healthView((await requireUser()).id));

const Resolve = z.object({
  key: z.string(),
  mode: z.enum(["branch", "prefer", "undo"]),
  prefer: z.string().optional(),
  default_scope: z.string().nullable().optional(),
});

export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  const b = Resolve.parse(await req.json());
  if (b.mode === "undo") return unresolveConflict(u.id, b.key);
  return settleConflict(u.id, { key: b.key, mode: b.mode, prefer: b.prefer, default_scope: b.default_scope ?? null }, u.name);
});
