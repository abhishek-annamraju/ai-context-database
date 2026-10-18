import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { domainOf, latestLadder, recomputeLadder } from "@/lib/services";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export const GET = handle(async () => {
  const u = await requireUser();
  return { ladder: await latestLadder(await domainOf(u.id)) };
});

export const POST = handle(async () => {
  const u = await requireUser();
  return { ladder: await recomputeLadder(await domainOf(u.id)) };
});
