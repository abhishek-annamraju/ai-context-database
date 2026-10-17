import "./env";
import { closePool } from "../lib/db";
import { seedSourceData } from "../lib/sim/seed";

seedSourceData({ writeDocs: true })
  .then(({ frames, manifest }) => {
    for (const [t, rows] of Object.entries(frames)) console.log(`${t.padEnd(16)} ${String(rows.length).padStart(8)} rows`);
    console.log(manifest);
  })
  .finally(closePool);
