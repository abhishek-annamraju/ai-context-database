import { z } from "zod";
import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { ask, recentQueries } from "@/lib/services";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.object({ question: z.string().min(3).max(500), persona: z.string().nullable().optional(), useLLM: z.boolean().optional() });

export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  const b = Body.parse(await req.json());
  return ask(u.id, b.question, b.persona ?? null, { useLLM: b.useLLM });
});

export const GET = handle(async () => ({ queries: await recentQueries((await requireUser()).id) }));
