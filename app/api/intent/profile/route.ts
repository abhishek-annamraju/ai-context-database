import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { getProfile, saveProfile } from "@/lib/services";
import type { IntentState } from "@/lib/engine/intent";

export const dynamic = "force-dynamic";

export const GET = handle(async () => ({ profile: await getProfile((await requireUser()).id) }));

export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  const { state } = (await req.json()) as { state: IntentState };
  return saveProfile(u.id, state);
});
