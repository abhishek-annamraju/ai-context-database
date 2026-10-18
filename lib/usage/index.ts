/** Usage tracking with cost estimates and per-person spending limits. */
import { one, q } from "../db";

// USD per million tokens (input, output, cache read, cache write) and per audio minute.
export const PRICES: Record<string, { in: number; out: number; cacheRead: number; cacheWrite: number }> = {
  "claude-fable-5-1": { in: 10, out: 50, cacheRead: 1, cacheWrite: 12.5 },
  "claude-opus-5-5": { in: 4, out: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-sonnet-5-5": { in: 2, out: 10, cacheRead: 0.2, cacheWrite: 2.5 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};
export const STT_PER_MINUTE: Record<string, number> = { "gpt-4o-mini-transcribe": 0.003, "gpt-4o-transcribe": 0.006, "whisper-1": 0.006 };

export interface TokenUsage { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }

export function estimateCost(model: string, u: TokenUsage): number {
  const p = PRICES[model] ?? PRICES["claude-opus-5-5"];
  return (
    (u.input_tokens * p.in + u.output_tokens * p.out + (u.cache_read_input_tokens ?? 0) * p.cacheRead + (u.cache_creation_input_tokens ?? 0) * p.cacheWrite) / 1e6
  );
}

export async function recordUsage(e: {
  userId: string | null; provider: "anthropic" | "openai"; model: string; purpose: string;
  usage?: TokenUsage; audioSeconds?: number; costUsd: number;
}) {
  if (!e.userId) return;
  await q(
    `INSERT INTO usage_events (user_id, provider, model, purpose, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, audio_seconds, cost_usd)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [e.userId, e.provider, e.model, e.purpose, e.usage?.input_tokens ?? 0, e.usage?.output_tokens ?? 0, e.usage?.cache_read_input_tokens ?? 0,
      e.usage?.cache_creation_input_tokens ?? 0, e.audioSeconds ?? 0, e.costUsd],
  );
}

export async function spentUsd(userId: string): Promise<number> {
  const r = await one<{ s: number }>("SELECT COALESCE(SUM(cost_usd), 0) AS s FROM usage_events WHERE user_id = $1", [userId]);
  return r?.s ?? 0;
}

export async function limitUsd(userId: string): Promise<number> {
  const u = await one<{ role: string; limit_usd: number | null }>("SELECT role, limit_usd FROM users WHERE id = $1", [userId]);
  if (!u) return 0;
  if (u.limit_usd !== null) return u.limit_usd;
  if (u.role === "admin") return Number(process.env.LIMIT_ADMIN_USD ?? 50);
  return Number(u.role === "guest" ? process.env.LIMIT_GUEST_USD ?? 0.5 : process.env.LIMIT_USER_USD ?? 5);
}

export class SpendLimitError extends Error {
  status = 402;
  constructor(public spent: number, public limit: number) {
    super(`Spending limit reached ($${spent.toFixed(2)} of $${limit.toFixed(2)}).`);
  }
}

/** All guests together, today (UTC). Guests are created automatically, so cap their total too. */
export async function guestSpendTodayUsd(): Promise<number> {
  const r = await one<{ s: number }>(
    `SELECT COALESCE(SUM(e.cost_usd), 0) AS s FROM usage_events e JOIN users u ON u.id = e.user_id
     WHERE u.role = 'guest' AND e.created_at >= date_trunc('day', now() AT TIME ZONE 'utc') AT TIME ZONE 'utc'`,
  );
  return r?.s ?? 0;
}

export async function assertWithinLimit(userId: string | null) {
  if (!userId) return;
  const [spent, limit] = await Promise.all([spentUsd(userId), limitUsd(userId)]);
  if (spent >= limit) throw new SpendLimitError(spent, limit);
  const u = await one<{ role: string }>("SELECT role FROM users WHERE id = $1", [userId]);
  if (u?.role === "guest") {
    const cap = Number(process.env.GUEST_DAILY_TOTAL_USD ?? 5);
    const total = await guestSpendTodayUsd();
    if (total >= cap) throw new SpendLimitError(total, cap);
  }
}
