import { z } from "zod";
import { handle } from "@/lib/http";
import { listDomains } from "@/lib/content";
import { requireUser } from "@/lib/auth/session";
import { wisChat, wisRefine } from "@/lib/wisAgent";
import { wisModel } from "@/lib/wisModel";
import type { IntentState } from "@/lib/engine/intent";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.object({
  page: z.string().max(200).default("/"),
  /** "model": Wis on the Step 2 context database, proposing changes for review. */
  mode: z.enum(["chat", "model"]).optional(),
  /** The Step 1 profile being refined: Wis edits it instead of answering data questions. */
  refine: z
    .object({
      domain: z.string().refine((d) => listDomains().includes(d), "unknown domain"),
      subdomains: z.array(z.string()).default([]),
      unresolved: z.array(z.string()).default([]),
      seeds: z.array(z.string().max(500)).max(50),
      swipes: z.record(z.string(), z.enum(["yes", "sort_of", "no"])),
      edits: z.record(z.string(), z.string()),
      pinned: z.record(z.string(), z.string()),
      personaDecisions: z.record(z.string(), z.string()),
      customPersonas: z.array(z.object({ id: z.string(), name: z.string(), description: z.string().default("") }).passthrough()).max(20),
      termScore: z.record(z.string(), z.number()),
      personaScore: z.record(z.string(), z.number()),
    })
    .passthrough()
    .optional(),
  messages: z.array(z.object({ role: z.enum(["user", "wis"]), text: z.string().max(2000) })).min(1).max(40),
});

/** Chat with Wis: returns one or two messages (each with an emotion), follow-up suggestions and, when refining, profile edits. */
export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  const b = Body.parse(await req.json());
  if (b.mode === "model") return wisModel(u.id, b.messages);
  if (b.refine) return wisRefine(u.id, b.messages, b.refine as unknown as IntentState);
  return wisChat(u.id, b.messages, b.page);
});
