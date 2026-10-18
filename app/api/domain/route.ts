import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { domainView } from "@/lib/services";

export const dynamic = "force-dynamic";

export const GET = handle(async () => domainView((await requireUser()).id));
