/**
 * Claude through the official SDK. Structured outputs are checked with zod, the stable
 * system prompt is cached, every call is scrubbed by the privacy layer first, metered,
 * and refused once the person's spending limit is reached.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { scrub } from "../privacy/scrub";
import { assertWithinLimit, estimateCost, recordUsage } from "../usage";

export const model = () => process.env.CONTEXT_DB_MODEL || "claude-opus-5-5";

export function llmAvailable(): boolean {
  if (process.env.CONTEXT_DB_OFFLINE === "1") return false;
  return !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

export interface ClaudeJsonArgs<T extends z.ZodType> {
  purpose: string;
  userId: string | null;
  schema: T;
  /** Stable instructions: cached between calls. */
  system: string;
  prompt: string;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
}

export async function claudeJson<T extends z.ZodType>(a: ClaudeJsonArgs<T>): Promise<z.infer<T>> {
  if (!llmAvailable()) throw new Error("LLM not configured");
  await assertWithinLimit(a.userId);
  const m = model();
  const clean = scrub(a.prompt).text;
  // Fallbacks: if a safety classifier declines, the server re-runs the request on a fallback model.
  const res = await getClient().beta.messages.parse({
    model: m,
    max_tokens: a.maxTokens ?? 16000,
    system: [{ type: "text", text: a.system, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: clean }],
    output_config: { effort: a.effort ?? "low", format: betaZodOutputFormat(a.schema) },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });
  await recordUsage({ userId: a.userId, provider: "anthropic", model: m, purpose: a.purpose, usage: res.usage, costUsd: estimateCost(m, res.usage) });
  if (res.stop_reason === "refusal") throw new Error("The model declined this request.");
  if (!res.parsed_output) throw new Error("The model's reply did not match the expected structure.");
  return res.parsed_output as z.infer<T>;
}
