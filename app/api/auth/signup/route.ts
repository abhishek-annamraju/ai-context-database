import { z } from "zod";
import { handle } from "@/lib/http";
import { signup, startSession } from "@/lib/auth/session";

const Body = z.object({ code: z.string().min(4), email: z.string().email(), name: z.string().max(80).default(""), password: z.string().min(8) });

export const POST = handle(async (req: Request) => {
  const b = Body.parse(await req.json());
  const u = await signup(b.code, b.email, b.name, b.password);
  await startSession(u);
  return { user: { id: u.id, name: u.name, role: u.role } };
});
