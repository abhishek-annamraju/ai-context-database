import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { consolidateWorkspace, memoryView } from "@/lib/services";

export const dynamic = "force-dynamic";

export const GET = handle(async () => memoryView((await requireUser()).id));
export const POST = handle(async () => consolidateWorkspace((await requireUser()).id));
