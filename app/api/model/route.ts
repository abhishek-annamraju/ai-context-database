import { z } from "zod";
import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import type { ModelAction } from "@/lib/model/apply";
import * as M from "@/lib/model/service";
import { modelChecks, modelCoverage } from "@/lib/model/downstream";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Action = z.object({ type: z.enum(["add_item", "update_item", "set_status", "set_owner", "merge", "split", "add_alternative", "resolve", "link", "unlink"]) }).passthrough();
const Actions = z.array(Action).min(1).max(200).transform((a) => a as unknown as ModelAction[]);
const Body = z.discriminatedUnion("op", [
  z.object({ op: z.literal("edit"), actions: Actions, reason: z.string().max(500).default("Edited in Step 2") }),
  z.object({ op: z.literal("propose"), title: z.string().min(1).max(200), rationale: z.string().max(1000).default(""), actions: Actions }),
  z.object({ op: z.literal("decide"), id: z.number().int(), accept: z.boolean() }),
  z.object({ op: z.literal("draft"), label: z.string().max(120).optional() }),
  z.object({ op: z.literal("approve"), acknowledged: z.array(z.string().max(400)).max(500).default([]), note: z.string().max(1000).optional() }),
  z.object({ op: z.literal("restore"), version: z.number().int() }),
  z.object({ op: z.literal("import_preview"), text: z.string().max(25_000_000) }),
  z.object({ op: z.literal("import_apply"), text: z.string().max(25_000_000) }),
  z.object({ op: z.literal("template_updates"), create: z.boolean().default(false) }),
  z.object({ op: z.literal("launch") }),
  z.object({ op: z.literal("review"), decisions: z.array(z.object({ id: z.string().max(200), choice: z.enum(["keep", "drop", "undo"]) })).min(1).max(200) }),
]);

/** The model view; `?history=<item>` an item's audit trail; `?diff=a,b` compares versions ("current" allowed); `?export=yaml|json` downloads it. */
export const GET = handle(async (req: Request) => {
  const u = await requireUser();
  const sp = new URL(req.url).searchParams;
  if (sp.has("history")) return M.itemHistory(u.id, sp.get("history")!);
  if (sp.has("diff")) {
    const [a, b] = sp.get("diff")!.split(",").map((x) => (x === "current" ? "current" : Number(x)));
    return M.diffVersions(u.id, a as number | "current", b as number | "current");
  }
  if (sp.has("export")) {
    const format = sp.get("export") === "json" ? "json" : "yaml";
    const text = await M.exportCurrent(u.id, format);
    return new Response(text, { headers: { "content-type": format === "json" ? "application/json" : "application/yaml", "content-disposition": `attachment; filename="context-model.${format === "json" ? "json" : "yaml"}"` } });
  }
  if (sp.has("proposals")) return M.listProposals(u.id, sp.get("proposals") === "all");
  if (sp.has("coverage")) return modelCoverage(u.id);
  if (sp.has("checks")) return modelChecks(u.id);
  return M.modelView(u.id);
});

export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  const b = Body.parse(await req.json());
  const actor = u.name;
  switch (b.op) {
    case "edit": return M.editModel(u.id, b.actions, actor, b.reason);
    case "propose": return { id: await M.propose(u.id, "human", b.title, b.rationale, b.actions) };
    case "decide": return M.decideProposal(u.id, b.id, b.accept, actor);
    case "draft": return M.saveDraft(u.id, actor, b.label);
    case "approve": return M.approveModel(u.id, actor, b.acknowledged, b.note);
    case "restore": return M.restoreVersion(u.id, b.version, actor);
    case "import_preview": return M.previewImport(u.id, b.text);
    case "import_apply": return M.applyImport(u.id, b.text, actor);
    case "template_updates": return M.templateUpdates(u.id, b.create);
    case "launch": return M.markLaunched(u.id, actor);
    case "review": return M.reviewItems(u.id, b.decisions, actor);
  }
});
