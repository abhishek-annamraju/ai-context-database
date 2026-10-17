import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { latestLadder, recomputeLadder } from "@/lib/services";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export const GET = handle(async () => {
  await requireUser();
  return { ladder: await latestLadder() };
});

export const POST = handle(async () => {
  await requireUser();
  return { ladder: await recomputeLadder() };
});
