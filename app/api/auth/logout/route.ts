import { handle } from "@/lib/http";
import { endSession } from "@/lib/auth/session";

export const POST = handle(async () => {
  endSession();
  return { ok: true };
});
