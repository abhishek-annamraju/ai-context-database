/** Real Postgres for tests: migrate and reseed every domain's source data once per run (generators are deterministic). */
export default async function setup() {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || "postgres://ctx:ctx@localhost:5432/ctxdb_test";
  process.env.ADMIN_EMAIL = "admin@test.local";
  process.env.ADMIN_PASSWORD = "admin-password";
  const { migrate } = await import("../lib/db/migrate");
  const { seedAll } = await import("../lib/sim/seed");
  const { closePool, q } = await import("../lib/db");
  await migrate();
  await seedAll();
  await q("DELETE FROM users WHERE role <> 'admin'");
  await q("DELETE FROM ctx.ladder_runs");
  await closePool();
}
