/** OpenAI speech-to-text for voice input. The transcript is scrubbed before it reaches Claude. */
import OpenAI, { toFile } from "openai";
import { assertWithinLimit, recordUsage, STT_PER_MINUTE } from "../usage";

export const sttAvailable = () => process.env.CONTEXT_DB_OFFLINE !== "1" && !!process.env.OPENAI_API_KEY;
export const sttModel = () => process.env.OPENAI_STT_MODEL || "gpt-4o-mini-transcribe";

export async function transcribe(audio: Blob, seconds: number, userId: string): Promise<string> {
  if (!sttAvailable()) throw new Error("Voice input is not configured");
  await assertWithinLimit(userId);
  const client = new OpenAI();
  const m = sttModel();
  const file = await toFile(audio, "voice.webm", { type: audio.type || "audio/webm" });
  const res = await client.audio.transcriptions.create({ file, model: m });
  await recordUsage({ userId, provider: "openai", model: m, purpose: "transcribe", audioSeconds: seconds, costUsd: (seconds / 60) * (STT_PER_MINUTE[m] ?? 0.006) });
  return res.text;
}
