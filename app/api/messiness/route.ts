import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { messinessView } from "@/lib/services";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const u = await requireUser();
  return { issues: await messinessView(u.id) };
});
