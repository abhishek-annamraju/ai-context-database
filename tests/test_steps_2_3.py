from context_db import messiness, sources
from data import traps


def test_sources_listed_and_covered(pack, db_path):
    conn = sources.MCPConnector(pack, db_path)
    res = conn.list_resources()
    kinds = {r.kind for r in res}
    assert {"table", "document", "wiki", "metrics_yaml"} <= kinds
    assert sum(r.kind == "table" for r in res) == 10
    rep = sources.CoverageReport(conn, ["downtime", "alarm threshold"])
    by = {c.source.name: c for c in rep.per_source}
    assert "downtime" in by["NPT classification manual"].covered
    assert "downtime" not in by["events"].covered  # the data never says "downtime"


def test_uncovered_terms_reported(pack, db_path):
    conn = sources.MCPConnector(pack, db_path)
    pack.key_terms.append({"term": "carbon intensity", "synonyms": ["carbon", "co2"]})
    try:
        rep = sources.CoverageReport(conn, ["carbon intensity", "NPT"])
        assert rep.uncovered_terms() == ["carbon intensity"]
    finally:
        pack.key_terms.pop()


def test_messiness_finds_planted_traps_without_rules(pack, db_path):
    issues = messiness.run_all(pack, db_path)
    by = {}
    for i in issues:
        by.setdefault(i.check, []).append(i)
    dup = by["duplicates"][0]
    assert dup.source == "daily_reports" and dup.details["by_rig_id"].keys() == {"R-07"}
    assert tuple(by["unit_mix"][0].details["groups"]) == traps.METRIC_RIGS
    assert any(i.column == "responsible_party" for i in by["nulls"])
    assert by["versioned_rows"][0].details["latest_version_null"] > 0
    assert by["renamed_value"][0].details == {"old": "Eagle North", "new": "EN-Block"}
    stale = set(by["stale_status"][0].details["keys"])
    assert stale >= {"W-023", "W-024", "W-028", "W-029", "W-038"}
    clash = by["term_clash"][0].details
    assert {clash["excludes"]["doc"], clash["includes"]["doc"]} == {"finance_memo", "ops_memo"}
