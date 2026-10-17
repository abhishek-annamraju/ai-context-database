import { z } from "zod";
import { handle } from "@/lib/http";
import { createInvite, requireAdmin } from "@/lib/auth/session";
import { adminOverview, setUserLimit } from "@/lib/services";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireAdmin();
  return adminOverview();
});

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("invite"), email: z.string().email().optional().or(z.literal("")) }),
  z.object({ action: z.literal("limit"), userId: z.string().uuid(), limit: z.number().min(0).nullable(), disabled: z.boolean().optional() }),
]);

export const POST = handle(async (req: Request) => {
  const admin = await requireAdmin();
  const b = Body.parse(await req.json());
  if (b.action === "invite") return { code: await createInvite(admin.id, b.email || null) };
  await setUserLimit(b.userId, b.limit, b.disabled);
  return { ok: true };
});
