import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { loadState, saveState } from "@/lib/services";

export const dynamic = "force-dynamic";

export const GET = handle(async () => ({ state: await loadState((await requireUser()).id) }));

export const PUT = handle(async (req: Request) => {
  const u = await requireUser();
  const body = await req.json();
  await saveState(u.id, body.state ?? {});
  return { ok: true };
});
