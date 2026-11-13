/**
 * The confidence gate: each chart gets a confidence from the signals the context layer raises, and a
 * route for a threshold. An open doctor query always goes to a coder, whatever the threshold.
 */
import type { QueueChart, Signal } from "./types";

export const SIGNALS: Record<Signal, { penalty: number; reason: string; hard?: boolean }> = {
  query_open: { penalty: 0.45, reason: "HF type missing: query sent to Dr. Meera", hard: true },
  minus25_unclear: { penalty: 0.3, reason: "-25 support unclear: the plan mixes the visit and the procedure" },
  new_rule_week: { penalty: 0.18, reason: "New rule version, first week: Summit -25 v2 from 1 Dec" },
  single_chronic: { penalty: 0.25, reason: "Only 1 chronic condition addressed: 99214 may be too high" },
};
export const DEFAULT_THRESHOLD = 0.8;

export const confidence = (c: Pick<QueueChart, "base" | "signals">) => Math.max(0, Math.round((c.base - c.signals.reduce((n, s) => n + SIGNALS[s].penalty, 0)) * 100) / 100);

export function route(c: Pick<QueueChart, "base" | "signals">, threshold: number) {
  const conf = confidence(c), hard = c.signals.find((s) => SIGNALS[s].hard);
  if (hard) return { conf, to: "coder" as const, reason: SIGNALS[hard].reason };
  if (conf >= threshold) return { conf, to: "auto" as const, reason: "All rules met with evidence" };
  return { conf, to: "coder" as const, reason: c.signals.map((s) => SIGNALS[s].reason).join("; ") || "Below the threshold" };
}

export function routeAll(queue: QueueChart[], threshold: number) {
  const r = queue.map((c) => ({ chart: c, ...route(c, threshold) }));
  return { rows: r, auto: r.filter((x) => x.to === "auto").length, coder: r.filter((x) => x.to === "coder").length };
}
