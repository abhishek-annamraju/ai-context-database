import "./env";
import { closePool } from "../lib/db";
import { seedAll } from "../lib/sim/seed";

seedAll({ writeDocs: true })
  .then((counts) => {
    for (const [t, n] of Object.entries(counts)) console.log(`${t.padEnd(28)} ${String(n).padStart(8)} rows`);
  })
  .finally(closePool);
