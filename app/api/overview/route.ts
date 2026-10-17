import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { overview } from "@/lib/services";

export const dynamic = "force-dynamic";

export const GET = handle(async () => overview((await requireUser()).id));
