import { z } from "zod";
import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { listDomains, loadPack } from "@/lib/content";
import { firstGuessLine, guessDomain } from "@/lib/engine/intent";
import { loadCatalog } from "@/lib/engine/catalog";

const Body = z.object({ texts: z.array(z.string().max(4000)).max(20).default([]), useSource: z.boolean().default(false) });

export const POST = handle(async (req: Request) => {
  await requireUser();
  const b = Body.parse(await req.json());
  let texts = b.texts;
  if (b.useSource) {
    const cat = await loadCatalog();
    texts = cat.tables.map((t) => `${t} ${cat.byTable[t].map((c) => `${c.name} ${(c.values ?? []).join(" ")}`).join(" ")}`.replace(/_/g, " "));
  }
  const ranking = guessDomain(texts, listDomains().map(loadPack));
  return { ranking, line: firstGuessLine(loadPack(ranking[0].domain)) };
});
