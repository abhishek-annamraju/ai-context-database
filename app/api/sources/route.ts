import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { sourcePreview, sourcesView } from "@/lib/services";

export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request) => {
  const u = await requireUser();
  const uri = new URL(req.url).searchParams.get("uri");
  return uri ? sourcePreview(u.id, uri) : sourcesView(u.id);
});
