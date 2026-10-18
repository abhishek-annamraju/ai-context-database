import { handle } from "@/lib/http";
import { currentUser } from "@/lib/auth/session";
import { usageForUser } from "@/lib/services";
import { llmAvailable, model } from "@/lib/ai/claude";
import { sttAvailable } from "@/lib/ai/stt";
import { loginRequired } from "@/lib/auth/mode";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const u = await currentUser();
  if (!u) return { user: null };
  return { user: { id: u.id, name: u.name, role: u.role, email: u.email }, usage: await usageForUser(u.id), ai: { llm: llmAvailable(), model: model(), stt: sttAvailable() }, loginRequired: loginRequired() };
});
