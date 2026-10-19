import { z } from "zod";
import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { contextView, extractWorkspace, reviewFragment, tableRecords, versions } from "@/lib/services";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export const GET = handle(async (req: Request) => {
  const u = await requireUser();
  const sp = new URL(req.url).searchParams;
  const table = sp.get("rows");
  if (table) return tableRecords(u.id, table, Number(sp.get("offset") ?? 0) || 0);
  const id = sp.get("versions");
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
  return extractWorkspace(u.id, b.docs, b.useLLM);
});

const Review = z.object({ id: z.string(), action: z.enum(["accept", "reject", "approve", "archive"]) });

export const PATCH = handle(async (req: Request) => {
  const u = await requireUser();
  const b = Review.parse(await req.json());
  if (!b.id.startsWith(`${u.id}:`)) return { ok: false };
  return reviewFragment(u.id, b.id, b.action);
});
