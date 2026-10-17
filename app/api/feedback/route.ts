import { z } from "zod";
import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { appFeedback, approveProposal, feedback, workspaceAccuracy } from "@/lib/services";
import type { Proposal } from "@/lib/engine/learn";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("answer"), queryId: z.number().int(), verdict: z.enum(["up", "down"]), hint: z.string().max(200).optional() }),
  z.object({ kind: z.literal("approve"), proposal: z.any() }),
  z.object({ kind: z.literal("app"), message: z.string().min(1).max(4000), page: z.string().optional() }),
]);

export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  const b = Body.parse(await req.json());
  if (b.kind === "answer") return feedback(u.id, b.queryId, b.verdict, b.hint);
  if (b.kind === "approve") {
    const p = b.proposal as Proposal;
    if (p?.fragment && !p.fragment.id.startsWith(`${u.id}:`)) return { ok: false, error: "not your workspace" };
    return approveProposal(u.id, p);
  }
  await appFeedback(u.id, b.message, b.page);
  return { ok: true };
});

/** Execution-based accuracy of this workspace on the eval set. */
export const GET = handle(async () => workspaceAccuracy((await requireUser()).id));
