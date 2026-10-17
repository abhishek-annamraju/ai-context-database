import "./env";
import { closePool } from "../lib/db";
import { migrate } from "../lib/db/migrate";

migrate()
  .then(() => console.log("migrated"))
  .finally(closePool);
