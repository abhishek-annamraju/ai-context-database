import { q } from "@/lib/db";
import { extractOffline } from "@/lib/engine/extract";
import { memoryFromExtraction } from "@/lib/engine/store";
import type { ConflictResolution } from "@/lib/engine/types";

export const ALL = ["glossary", "reporting_standard", "npt_manual", "sensor_guide", "finance_memo", "ops_memo", "wiki", "well_plans", "metrics"];
export const RESOLVED: ConflictResolution = { key: "metric.cost_per_foot", mode: "branch", default_scope: "finance" };

export function memFor(docs: string[], resolutions: ConflictResolution[] = []) {
  return memoryFromExtraction(extractOffline(docs, { idPrefix: "t" }), resolutions);
}

export async function newUser(role: "guest" | "member" = "guest") {
  const [u] = await q<{ id: string }>("INSERT INTO users (name, role, email) VALUES ($1, $2, $3) RETURNING id", [
    `Test ${Math.random().toString(36).slice(2, 7)}`, role, role === "member" ? `m${Date.now()}${Math.random().toString(36).slice(2, 6)}@x.io` : null,
  ]);
  return u.id;
}
