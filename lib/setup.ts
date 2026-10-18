/** Is this deployment configured? Each check says what's wrong and how to fix it. Never returns secret values. */
import { databaseUrl, hasDatabaseUrl, one } from "./db";

export interface Check { id: string; ok: boolean; label: string; fix?: string; detail?: string }

export async function setupStatus(): Promise<{ ok: boolean; checks: Check[] }> {
  const checks: Check[] = [];
  const secret = process.env.SESSION_SECRET ?? "";
  checks.push({
    id: "session_secret", ok: secret.length >= 16, label: "SESSION_SECRET is set (16+ characters)",
    fix: "In Vercel → Settings → Environment Variables, add SESSION_SECRET (e.g. the output of `openssl rand -base64 48`), then redeploy.",
  });
  const hasUrl = hasDatabaseUrl();
  checks.push({
    id: "database_url", ok: hasUrl, label: "Database URL is set",
    fix: "Add DATABASE_URL (your Neon connection string) for Production and Preview, then redeploy.",
    detail: hasUrl ? `host: ${safeHost()}` : undefined,
  });
  if (!hasUrl) return finish(checks);

  try {
    await one("SELECT 1");
    checks.push({ id: "db_reachable", ok: true, label: "Database is reachable" });
  } catch (e) {
    checks.push({ id: "db_reachable", ok: false, label: "Database is reachable", detail: short(e), fix: "Check the connection string (user, password, host) and that it ends with ?sslmode=require for Neon." });
    return finish(checks);
  }
  const migrated = await one<{ ok: boolean }>("SELECT to_regclass('public.users') IS NOT NULL AND to_regclass('ctx.fragments') IS NOT NULL AS ok");
  checks.push({ id: "migrated", ok: !!migrated?.ok, label: "Tables are created", fix: "Redeploy (the build runs the migration), or run `npm run db:migrate` with DATABASE_URL set to your Neon URL." });
  const seeded = await one<{ ok: boolean }>("SELECT to_regclass('ridgeline.sensor_readings') IS NOT NULL AS ok");
  checks.push({ id: "seeded", ok: !!seeded?.ok, label: "Ridgeline source data is loaded", fix: "From your machine: `DATABASE_URL=<neon url> npm run db:seed`." });
  const others = await one<{ ok: boolean }>("SELECT to_regclass('northstar.milestones') IS NOT NULL AND to_regclass('keyline.stage_history') IS NOT NULL AS ok");
  checks.push({ id: "seeded_more", ok: !!others?.ok, label: "NorthStar Lending and Keyline Identity data is loaded (optional)", fix: "From your machine: `DATABASE_URL=<neon url> npm run db:seed` (seeds all three industries)." });
  if (migrated?.ok) {
    const ladder = await one<{ n: number }>("SELECT COUNT(*)::int n FROM ctx.ladder_runs");
    checks.push({ id: "ladder", ok: (ladder?.n ?? 0) > 0, label: "Accuracy ladder is precomputed (optional)", fix: "From your machine: `DATABASE_URL=<neon url> npm run ladder`, or press Recompute in Step 8 (Memory tab)." });
    const admin = await one<{ n: number }>("SELECT COUNT(*)::int n FROM users WHERE role = 'admin'");
    checks.push({ id: "admin", ok: (admin?.n ?? 0) > 0, label: "Admin account exists (optional)", fix: "Set ADMIN_EMAIL and ADMIN_PASSWORD, then redeploy (the migration creates it)." });
  }
  return finish(checks);
}

const OPTIONAL = new Set(["ladder", "admin", "seeded_more"]);
const finish = (checks: Check[]) => ({ ok: checks.every((c) => c.ok || OPTIONAL.has(c.id)), checks });
const short = (e: unknown) => String((e as Error)?.message ?? e).split("\n")[0].slice(0, 200);
function safeHost() {
  try {
    return new URL(databaseUrl()).host;
  } catch {
    return "unparseable URL";
  }
}
