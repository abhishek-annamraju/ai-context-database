import duckdb
import yaml

from data import generator, traps

RULES = generator.ROOT / "domains" / "drilling" / "rules.yaml"


def test_simulation_is_deterministic():
    a, b = generator.simulate(), generator.simulate()
    for (name, da), (_, db) in zip(a.items(), b.items()):
        assert da.equals(db), name


def test_sizes_match_spec(db_path):
    con = duckdb.connect(str(db_path), read_only=True)
    n = lambda t: con.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
    assert 40 <= n("wells") <= 60
    assert 10 <= n("rigs") <= 15
    assert 1000 <= n("events") <= 3000
    assert 50_000 <= n("sensor_readings") <= 200_000
    countries = con.execute("SELECT COUNT(DISTINCT country) FROM wells").fetchone()[0]
    assert 3 <= countries <= 4


def test_every_trap_is_planted(db_path):
    con = duckdb.connect(str(db_path), read_only=True)
    rules = yaml.safe_load(RULES.read_text())["traps"]
    assert len(rules) == 8
    for r in rules:
        rows = con.execute(r["detect_sql"]).fetchall()
        assert rows and rows[0][0], f"trap {r['id']} ({r['name']}) not detectable"


def test_metric_rigs_are_exactly_the_documented_ones(db_path):
    con = duckdb.connect(str(db_path), read_only=True)
    rigs = [r[0] for r in con.execute(
        "SELECT rig_id FROM daily_reports GROUP BY rig_id HAVING MAX(md_end) < 7000 ORDER BY 1").fetchall()]
    assert tuple(rigs) == traps.METRIC_RIGS


def test_r07_duplicates_only_in_march(db_path):
    con = duckdb.connect(str(db_path), read_only=True)
    rows = con.execute(
        "SELECT DISTINCT rig_id, month(report_date) FROM daily_reports GROUP BY rig_id, report_date HAVING COUNT(*) > 1").fetchall()
    assert rows == [("R-07", 3)]
