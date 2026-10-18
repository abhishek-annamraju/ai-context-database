import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { clientPack, packsSummary } from "@/lib/services";

export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request) => {
  await requireUser();
  const domain = new URL(req.url).searchParams.get("domain");
  return domain ? { pack: clientPack(domain) } : { packs: packsSummary() };
});
