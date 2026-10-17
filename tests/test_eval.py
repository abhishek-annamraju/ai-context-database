import duckdb

from eval.runner import evaluate, gold_predictor, load_questions, naive_predictor, normalize, results_match, run_sql


def test_question_set_shape():
    qs = load_questions()
    assert len({q["id"] for q in qs}) == len(qs)
    assert len(qs) >= 40
    for q in qs:
        assert q["difficulty"] in ("easy", "medium", "hard")
        assert q["persona"]
        assert (q["gold_sql"] is None) == (not q["answerable"])


def test_gold_scores_perfectly(db_path):
    res = evaluate(gold_predictor, db=db_path)
    assert res["accuracy"] == 1.0
    assert res["unanswerable_guessed"] == 0


def test_doc_dependent_questions_actually_need_docs(db_path):
    """For every question tagged with a document, the schema-only SQL must give a different answer."""
    con = duckdb.connect(str(db_path), read_only=True)
    for q in load_questions():
        if not q["answerable"]:
            continue
        same = results_match(run_sql(con, q["naive_sql"]), run_sql(con, q["gold_sql"]))
        assert same == (not q["needs_docs"]), q["id"]


def test_schema_only_baseline_is_low(db_path):
    res = evaluate(naive_predictor, db=db_path)
    assert res["accuracy"] < 0.5
    assert res["unanswerable_abstained"] == 0


def test_normalize_is_order_and_float_insensitive():
    assert normalize([(1, 2.0000001), ("a", None)]) == normalize([("a", None), (1, 2.0)])
