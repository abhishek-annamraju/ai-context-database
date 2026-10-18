import "./env";
import { closePool, q } from "../lib/db";
import { DOMAINS } from "../lib/domains";
import { loadCatalog } from "../lib/engine/catalog";
import { runLadder } from "../lib/engine/ladder";

/** Precompute the accuracy ladder for each domain (or the ones named on the command line). */
(async () => {
  const named = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  for (const domain of named.length ? named : Object.keys(DOMAINS)) {
    const t0 = Date.now();
    const res = await runLadder(await loadCatalog(domain));
    console.log(`\n== ${domain}`);
    for (const r of res.rungs) console.log(r.name.padEnd(36), `${r.correct}/${r.total}`.padStart(6), `${Math.round(r.accuracy * 100)}%`.padStart(5), "unanswerable abstained", r.abstained_unanswerable, "fragments", r.fragments);
    console.log("corrections:", res.corrections);
    console.log("tokens:", res.tokens);
    console.log("learning experiment:", { ...res.learningExperiment, corrections: res.learningExperiment.corrections.map((c) => `${c.kind}${c.fixed ? " ✓" : " ✗"} ${c.question}`) });
    if (!process.argv.includes("--no-save")) {
      await q("INSERT INTO ctx.ladder_runs (result, domain) VALUES ($1, $2)", [JSON.stringify(res), domain]);
      console.log("saved ladder run");
    }
    console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s`);
  }
})().finally(closePool);
