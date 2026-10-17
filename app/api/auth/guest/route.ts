import { handle } from "@/lib/http";
import { createGuest, startSession } from "@/lib/auth/session";

export const POST = handle(async () => {
  const u = await createGuest();
  await startSession(u);
  return { user: { id: u.id, name: u.name, role: u.role } };
});
