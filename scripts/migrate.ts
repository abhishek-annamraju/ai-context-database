import "./env";
import { closePool, hasDatabaseUrl } from "../lib/db";
import { migrate } from "../lib/db/migrate";

if (!hasDatabaseUrl()) {
  // Don't fail the deploy: the app still builds; migrate once the variable is set.
  console.warn("⚠ No DATABASE_URL at build time: skipping migration. Set it in Vercel (Production + Preview) and redeploy.");
  process.exit(0);
}

migrate()
  .then(() => console.log("migrated"))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(closePool);
