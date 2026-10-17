"""Execution-based eval runner.

Runs a predictor over eval/questions.yaml, executes predicted and gold SQL on
DuckDB and compares result sets (unordered, numbers rounded to 2 dp).

Predictors:
  gold   sanity check, should score 100%
  naive  schema-only analyst (the naive_sql field) - offline baseline
  llm    schema-only LLM prompt (needs ANTHROPIC_API_KEY)

    python -m eval.runner --predictor naive
"""
from __future__ import annotations

import argparse
import datetime as dt
import decimal
import json
from collections import defaultdict
from pathlib import Path
from typing import Callable

import duckdb
import yaml

ROOT = Path(__file__).resolve().parent.parent
QUESTIONS = ROOT / "eval" / "questions.yaml"
DB = ROOT / "data" / "output" / "ridgeline.duckdb"
RUNS = ROOT / "runs"

Predictor = Callable[[dict], "str | None"]  # returns SQL, or None to abstain


def load_questions(path: Path = QUESTIONS) -> list[dict]:
    qs = yaml.safe_load(path.read_text())["questions"]
    for q in qs:
        q.setdefault("answerable", True)
        q.setdefault("needs_docs", [])
    return qs


def _norm(v):
    if isinstance(v, decimal.Decimal):
        v = float(v)
    if isinstance(v, float):
        return round(v, 2) + 0.0  # +0.0 folds -0.0
    if isinstance(v, (dt.date, dt.datetime)):
        return v.isoformat()
    return v


def normalize(rows) -> list[tuple]:
    return sorted((tuple(_norm(v) for v in r) for r in rows), key=repr)


def run_sql(con, sql: str):
    return con.execute(sql).fetchall()


def results_match(a, b) -> bool:
    return normalize(a) == normalize(b)


def schema_ddl(con) -> str:
    out = []
    for (t,) in con.execute("SELECT table_name FROM information_schema.tables ORDER BY 1").fetchall():
        cols = con.execute(
            "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = ? ORDER BY ordinal_position", [t]
        ).fetchall()
        out.append(f"{t}({', '.join(f'{c} {ty}' for c, ty in cols)})")
    return "\n".join(out)


def gold_predictor(q):
    return q["gold_sql"]


def naive_predictor(q):
    return q.get("naive_sql")


def make_llm_predictor(con, context: str = "") -> Predictor:
    from context_db import llm

    ddl = schema_ddl(con)
    system = (
        "You write DuckDB SQL for a drilling-operations database. Reply with one SQL query in a ```sql block. "
        "If the database cannot answer the question, reply with the single word ABSTAIN."
    )

    def predict(q):
        prompt = f"Schema:\n{ddl}\n\n{('Context:\n' + context + '\n\n') if context else ''}Question: {q['question']}"
        return llm.extract_sql(llm.complete(prompt, system=system))

    return predict


def evaluate(predictor: Predictor, questions: list[dict] | None = None, db: Path = DB) -> dict:
    questions = questions or load_questions()
    con = duckdb.connect(str(db), read_only=True)
    per_q = []
    for q in questions:
        rec = {"id": q["id"], "answerable": q["answerable"], "needs_docs": q["needs_docs"], "difficulty": q.get("difficulty")}
        try:
            sql = predictor(q)
        except Exception as e:  # predictor failure counts as wrong, not as abstention
            rec.update(sql=None, abstained=False, correct=False, error=f"predictor: {e}")
            per_q.append(rec)
            continue
        rec["sql"] = sql
        rec["abstained"] = sql is None
        if not q["answerable"]:
            rec["correct"] = sql is None
        elif sql is None:
            rec["correct"] = False
        else:
            try:
                rec["correct"] = results_match(run_sql(con, sql), run_sql(con, q["gold_sql"]))
            except Exception as e:
                rec["correct"] = False
                rec["error"] = str(e).splitlines()[0]
        per_q.append(rec)
    con.close()
    return summarize(per_q)


def summarize(per_q: list[dict]) -> dict:
    ans = [r for r in per_q if r["answerable"]]
    unans = [r for r in per_q if not r["answerable"]]
    by_doc = defaultdict(lambda: [0, 0])
    for r in ans:
        for d in r["needs_docs"] or ["schema"]:
            by_doc[d][0] += r["correct"]
            by_doc[d][1] += 1
    return {
        "n_questions": len(per_q),
        "accuracy": round(sum(r["correct"] for r in ans) / max(len(ans), 1), 4),
        "answerable_correct": sum(r["correct"] for r in ans),
        "answerable_total": len(ans),
        "unanswerable_abstained": sum(r["abstained"] for r in unans),
        "unanswerable_guessed": sum(not r["abstained"] for r in unans),
        "by_doc": {d: {"correct": c, "total": t} for d, (c, t) in sorted(by_doc.items())},
        "questions": per_q,
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--predictor", choices=["gold", "naive", "llm"], default="naive")
    ap.add_argument("--out", type=Path, default=None)
    args = ap.parse_args()
    if args.predictor == "llm":
        con = duckdb.connect(str(DB), read_only=True)
        pred = make_llm_predictor(con)
    else:
        pred = {"gold": gold_predictor, "naive": naive_predictor}[args.predictor]
    res = evaluate(pred)
    res["predictor"] = args.predictor
    res["run_at"] = dt.datetime.now().isoformat(timespec="seconds")
    out = args.out or RUNS / f"baseline_{args.predictor}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(res, indent=2, default=str))
    print(f"predictor={args.predictor}  accuracy={res['accuracy']:.1%} "
          f"({res['answerable_correct']}/{res['answerable_total']})  "
          f"unanswerable: abstained {res['unanswerable_abstained']}, guessed {res['unanswerable_guessed']}")
    for d, s in res["by_doc"].items():
        print(f"  needs {d:20s} {s['correct']:>3}/{s['total']}")
    wrong = [r["id"] for r in res["questions"] if r["answerable"] and not r["correct"]]
    print("wrong:", " ".join(wrong) or "-")
    errs = [(r["id"], r["error"]) for r in res["questions"] if r.get("error")]
    for i, e in errs:
        print(f"  ERROR {i}: {e}")
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
