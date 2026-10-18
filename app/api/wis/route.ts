import { z } from "zod";
import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { wisChat } from "@/lib/wisAgent";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.object({
  page: z.string().max(200).default("/"),
  messages: z.array(z.object({ role: z.enum(["user", "wis"]), text: z.string().max(2000) })).min(1).max(40),
});

/** Chat with Wis: returns one or two messages (each with an emotion) and follow-up suggestions. */
export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  const b = Body.parse(await req.json());
  return wisChat(u.id, b.messages, b.page);
});
