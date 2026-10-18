import "./env";
import { closePool, runReadOnly } from "../lib/db";
import { loadQuestions } from "../lib/content";
import { schemaOf } from "../lib/engine/catalog";
import { evaluate, goldPredictor, naivePredictor, sameResult } from "../lib/eval";

/** Checks each domain's eval set: gold scores 100%, and naive differs from gold exactly on questions that need a document. */
(async () => {
  const domains = process.argv.slice(2).length ? process.argv.slice(2) : ["drilling", "lending", "sales"];
  for (const domain of domains) {
    const qs = loadQuestions(domain);
    if (!qs.length) continue;
    const schema = schemaOf(domain);
    for (const [name, p] of [["gold", goldPredictor], ["naive", naivePredictor]] as const) {
      const r = await evaluate(p, qs);
      console.log(domain, name, r.accuracy, `${r.answerable_correct}/${r.answerable_total}`, "abstained", r.unanswerable_abstained, r.questions.filter((x) => x.error).map((x) => `${x.id}: ${x.error}`));
    }
    for (const q of qs.filter((q) => q.answerable)) {
      const g = await runReadOnly(q.gold_sql!, 8000, schema);
      const same = sameResult((await runReadOnly(q.naive_sql!, 8000, schema)).rows, g.rows);
      if (same !== (q.needs_docs.length === 0)) console.log("MISMATCH", domain, q.id, "same:", same, q.needs_docs);
      if (g.rows.length === 0) console.log("EMPTY GOLD", domain, q.id);
    }
  }
})().finally(closePool);
