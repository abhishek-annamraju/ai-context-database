import { z } from "zod";
import { handle } from "@/lib/http";
import { login, startSession } from "@/lib/auth/session";

const Body = z.object({ email: z.string().email(), password: z.string().min(1) });

export const POST = handle(async (req: Request) => {
  const b = Body.parse(await req.json());
  const u = await login(b.email, b.password);
  await startSession(u);
  return { user: { id: u.id, name: u.name, role: u.role } };
});
