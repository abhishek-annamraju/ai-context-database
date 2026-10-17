/** Real Postgres for tests: migrate and (re)seed the source data once per run. */
export default async function setup() {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || "postgres://ctx:ctx@localhost:5432/ctxdb_test";
  process.env.ADMIN_EMAIL = "admin@test.local";
  process.env.ADMIN_PASSWORD = "admin-password";
  const { migrate } = await import("../lib/db/migrate");
  const { seedSourceData, sourceDataPresent } = await import("../lib/sim/seed");
  const { closePool, q } = await import("../lib/db");
  await migrate();
  if (!(await sourceDataPresent())) await seedSourceData();
  await q("DELETE FROM users WHERE role <> 'admin'");
  await q("DELETE FROM ctx.ladder_runs");
  await closePool();
}
