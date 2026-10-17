import { handle } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/auth/session";
import { sttAvailable, transcribe } from "@/lib/ai/stt";
import { scrub } from "@/lib/privacy/scrub";

export const maxDuration = 60;

export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  if (!sttAvailable()) throw new HttpError(503, "Voice input is not configured (OPENAI_API_KEY).");
  const form = await req.formData();
  const audio = form.get("audio");
  const seconds = Number(form.get("seconds") ?? 0);
  if (!(audio instanceof Blob) || audio.size > 10_000_000) throw new HttpError(400, "Send an audio file under 10 MB.");
  const text = await transcribe(audio, Math.max(1, seconds), u.id);
  return { text: scrub(text).text };
});
