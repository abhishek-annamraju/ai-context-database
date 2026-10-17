import { z } from "zod";
import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { ALL_DOCS, contextView, extractWorkspace, reviewFragment, versions } from "@/lib/services";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export const GET = handle(async (req: Request) => {
  const u = await requireUser();
  const id = new URL(req.url).searchParams.get("versions");
  if (id) {
    if (!id.startsWith(`${u.id}:`)) return { versions: [] };
    return { versions: await versions(id) };
  }
  return contextView(u.id);
});

const Extract = z.object({ docs: z.array(z.string()).optional(), useLLM: z.boolean().default(false) });

export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  const b = Extract.parse(await req.json().catch(() => ({})));
  const docs = (b.docs ?? ALL_DOCS()).filter((d) => ALL_DOCS().includes(d));
  return extractWorkspace(u.id, docs, b.useLLM);
});

const Review = z.object({ id: z.string(), action: z.enum(["accept", "reject", "approve", "archive"]) });

export const PATCH = handle(async (req: Request) => {
  const u = await requireUser();
  const b = Review.parse(await req.json());
  if (!b.id.startsWith(`${u.id}:`)) return { ok: false };
  return reviewFragment(u.id, b.id, b.action);
});
