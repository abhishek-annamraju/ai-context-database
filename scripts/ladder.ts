import "./env";
import { closePool, q } from "../lib/db";
import { loadCatalog } from "../lib/engine/catalog";
import { runLadder } from "../lib/engine/ladder";

(async () => {
  const t0 = Date.now();
  const res = await runLadder(await loadCatalog());
  for (const r of res.rungs) console.log(r.name.padEnd(30), `${r.correct}/${r.total}`.padStart(6), `${Math.round(r.accuracy * 100)}%`.padStart(5), "unanswerable abstained", r.abstained_unanswerable, "fragments", r.fragments);
  console.log("corrections:", res.corrections);
  console.log("tokens:", res.tokens);
  console.log("learning experiment:", { ...res.learningExperiment, corrections: res.learningExperiment.corrections.map((c) => `${c.kind}${c.fixed ? " ✓" : " ✗"} ${c.question}`) });
  if (!process.argv.includes("--no-save")) {
    await q("INSERT INTO ctx.ladder_runs (result) VALUES ($1)", [JSON.stringify(res)]);
    console.log("saved ladder run");
  }
  console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s`);
})().finally(closePool);
