import "./env";
import { closePool, runReadOnly } from "../lib/db";
import { loadQuestions } from "../lib/content";
import { evaluate, goldPredictor, naivePredictor, sameResult } from "../lib/eval";

(async () => {
  for (const [name, p] of [["gold", goldPredictor], ["naive", naivePredictor]] as const) {
    const r = await evaluate(p);
    console.log(name, r.accuracy, `${r.answerable_correct}/${r.answerable_total}`, "abstained", r.unanswerable_abstained, r.questions.filter((x) => x.error).map((x) => `${x.id}: ${x.error}`));
  }
  for (const q of loadQuestions().filter((q) => q.answerable)) {
    const same = sameResult((await runReadOnly(q.naive_sql!)).rows, (await runReadOnly(q.gold_sql!)).rows);
    if (same !== (q.needs_docs.length === 0)) console.log("MISMATCH", q.id, "same:", same, q.needs_docs);
    const g = await runReadOnly(q.gold_sql!);
    if (g.rows.length === 0) console.log("EMPTY GOLD", q.id);
  }
})().finally(closePool);
