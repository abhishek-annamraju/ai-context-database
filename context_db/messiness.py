"""Step 3 - Messiness report.

Finds what is wrong in the raw sources *without* reading rules.yaml: the
checks are generic, parameterised only by the domain pack's ``messiness``
section (snapshot date, grouping columns, which status needs freshness).

Checks
  duplicates      rows identical except for their id
  versioned_rows  several versions of the same record (re-send counters)
  unit_mix        a group whose values sit ~3.28x below the rest (metres vs feet)
  nulls           missing values, flagged harder on categorical columns
  stale_status    "active" statuses with no recent activity
  renamed_value   a category value that stops exactly when a similar one starts
  term_clash      two documents defining the same term in opposite ways
"""
from __future__ import annotations

import re
from dataclasses import asdict, dataclass, field
from datetime import date
from pathlib import Path

import duckdb
import pandas as pd

from context_db.intent import DomainPack

SEVERITY_ORDER = {"high": 0, "medium": 1, "low": 2}
FT_PER_M = 3.28084


@dataclass
class Issue:
    check: str
    severity: str
    source: str
    message: str
    count: int = 0
    column: str | None = None
    evidence_sql: str | None = None
    details: dict = field(default_factory=dict)

    def as_dict(self):
        return asdict(self)


def _cols(con, table):
    return con.execute(
        "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = ? ORDER BY ordinal_position", [table]
    ).fetchall()


def _tables(con):
    return [t for (t,) in con.execute("SELECT table_name FROM information_schema.tables ORDER BY 1").fetchall()]


def _q(c):
    return f'"{c}"'


# --------------------------------------------------------------------------- table checks
def check_duplicates(con, table) -> list[Issue]:
    cols = _cols(con, table)
    first = cols[0][0]
    n, nd = con.execute(f"SELECT COUNT(*), COUNT(DISTINCT {_q(first)}) FROM {table}").fetchone()
    if not (first.endswith("_id") and n == nd):
        return []  # no surrogate id: exact duplicates would be caught by versioned_rows / not meaningful
    rest = ", ".join(_q(c) for c, _ in cols[1:])
    sql = f"SELECT {rest}, COUNT(*) AS copies FROM {table} GROUP BY ALL HAVING COUNT(*) > 1"
    df = con.execute(sql).df()
    if df.empty:
        return []
    extra = int((df["copies"] - 1).sum())
    details = {}
    for gc in ("rig_id", "wellbore_id"):
        if gc in df.columns:
            details["by_" + gc] = df.groupby(gc)["copies"].count().to_dict()
    date_cols = [c for c, t in cols if t == "DATE"]
    if date_cols:
        d = pd.to_datetime(df[date_cols[0]])
        details["date_range"] = [str(d.min().date()), str(d.max().date())]
    where = ""
    if details.get("by_rig_id") and len(details["by_rig_id"]) == 1:
        where = f" (all on {next(iter(details['by_rig_id']))}"
        where += f", {details['date_range'][0]} to {details['date_range'][1]})" if "date_range" in details else ")"
    return [Issue("duplicates", "high", table, f"{extra} rows in {table} duplicate another row except for {first}{where}.",
                  extra, first, sql, details)]


def check_versioned_rows(con, table) -> list[Issue]:
    cols = _cols(con, table)
    ver = [c for c, t in cols if t in ("INTEGER", "BIGINT") and re.search(r"(_key|version|_seq)$", c)]
    if not ver:
        return []
    v = ver[0]
    natural = [c for c, t in cols if c != v and t in ("VARCHAR", "TIMESTAMP", "DATE")]
    value_cols = [c for c, t in cols if c != v and c not in natural]
    nat = ", ".join(_q(c) for c in natural)
    sql = f"SELECT {nat}, COUNT(*) AS versions FROM {table} GROUP BY ALL HAVING COUNT(*) > 1"
    n_multi = con.execute(f"SELECT COUNT(*) FROM ({sql})").fetchone()[0]
    if not n_multi:
        return []
    details = {"version_column": v, "natural_key": natural}
    msg = f"{n_multi:,} records in {table} have several versions (same {', '.join(natural)}; different {v})."
    if value_cols:
        vc = value_cols[0]
        latest_null = con.execute(
            f"SELECT COUNT(*) FROM (SELECT * FROM {table} QUALIFY ROW_NUMBER() OVER (PARTITION BY {nat} ORDER BY {_q(v)} DESC) = 1"
            f" AND {_q(vc)} IS NULL AND {_q(v)} > 1)"
        ).fetchone()[0]
        details["latest_version_null"] = int(latest_null)
        if latest_null:
            msg += f" In {latest_null} of them the newest version has a NULL {vc} — 'latest non-null' and 'latest' disagree."
    return [Issue("versioned_rows", "medium", table, msg, n_multi, v, sql, details)]


def check_unit_mix(con, table, group_columns) -> list[Issue]:
    cols = dict(_cols(con, table))
    groups = [g for g in group_columns if g in cols]
    if not groups:
        return []
    g = groups[0]
    out = []
    for c, t in cols.items():
        if t != "DOUBLE":
            continue
        df = con.execute(f"SELECT {_q(g)} AS grp, MAX({_q(c)}) AS mx FROM {table} GROUP BY 1").df().dropna()
        if len(df) < 4 or (df["mx"] <= 0).any():
            continue
        med = df["mx"].median()
        df["ratio"] = df["mx"] / med
        low = df[(df["ratio"] > 1 / FT_PER_M - 0.07) & (df["ratio"] < 1 / FT_PER_M + 0.07)]
        normal = df[(df["ratio"] > 0.7) & (df["ratio"] < 1.4)]
        if len(low) and len(normal) >= len(df) / 2:
            grps = sorted(low["grp"].tolist())
            out.append(Issue(
                "unit_mix", "high", table,
                f"{table}.{c}: {', '.join(grps)} run ~{1 / low['ratio'].mean():.2f}x lower than the other {g}s — looks like metres vs feet.",
                len(grps), c,
                f"SELECT {_q(g)}, MAX({_q(c)}) FROM {table} GROUP BY 1 ORDER BY 2",
                {"groups": grps, "ratio": round(float(1 / low["ratio"].mean()), 3)},
            ))
    # Report one issue per table, merging columns that flag the same groups.
    merged = {}
    for i in out:
        key = tuple(i.details["groups"])
        if key in merged:
            merged[key].column += f", {i.column}"
            merged[key].message = merged[key].message.replace(f"{table}.", f"{table}.{i.column} / ", 1)
        else:
            merged[key] = i
    return list(merged.values())


def check_nulls(con, table) -> list[Issue]:
    out = []
    n = con.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
    if not n:
        return out
    for c, t in _cols(con, table):
        k = con.execute(f"SELECT COUNT(*) FROM {table} WHERE {_q(c)} IS NULL").fetchone()[0]
        if not k:
            continue
        rate = k / n
        sev = "medium" if t == "VARCHAR" and rate < 0.5 else "low"
        msg = f"{table}.{c} is NULL in {k:,} rows ({rate:.0%})."
        if sev == "medium":
            msg += " A missing category often *means* something (e.g. 'unknown' or 'under review') — needs a rule."
        out.append(Issue("nulls", sev, table, msg, k, c, f"SELECT * FROM {table} WHERE {_q(c)} IS NULL LIMIT 20", {"rate": round(rate, 4)}))
    return out


def check_stale_status(con, cfg: dict, as_of: date) -> list[Issue]:
    t, key, sc = cfg["table"], cfg["key"], cfg["status_col"]
    active = ", ".join(f"'{v}'" for v in cfg["active_values"])
    sql = (
        f"WITH seen AS ({cfg['last_seen_sql'].strip()}) "
        f"SELECT t.{_q(key)}, seen.last_seen FROM {t} t LEFT JOIN seen ON seen.key = t.{_q(key)} "
        f"WHERE t.{_q(sc)} IN ({active}) AND (seen.last_seen IS NULL OR seen.last_seen < DATE '{as_of}' - INTERVAL {int(cfg['max_age_days'])} DAY)"
    )
    df = con.execute(sql).df()
    if df.empty:
        return []
    return [Issue(
        "stale_status", "high", t,
        f"{len(df)} rows in {t} say {sc} in ({active}) but have no activity for {cfg['max_age_days']}+ days before {as_of}: "
        f"{', '.join(df[key].astype(str).tolist())}.",
        len(df), sc, sql, {"keys": df[key].astype(str).tolist()},
    )]


def _initials(s: str) -> str:
    return "".join(w[0] for w in re.findall(r"[A-Za-z]+", s)).upper()


def _similar_names(a: str, b: str) -> bool:
    ta, tb = set(re.findall(r"[a-z]+", a.lower())), set(re.findall(r"[a-z]+", b.lower()))
    if ta & tb:
        return True
    pa, pb = re.match(r"[A-Za-z]+", a), re.match(r"[A-Za-z]+", b)
    return bool((pb and _initials(a) == pb.group(0).upper() and len(pb.group(0)) <= 4)
                or (pa and _initials(b) == pa.group(0).upper() and len(pa.group(0)) <= 4))


def check_renamed_values(con, table, date_col) -> list[Issue]:
    out = []
    for c, t in _cols(con, table):
        if t != "VARCHAR" or c.endswith("_id") or c in ("status",):
            continue
        df = con.execute(
            f"SELECT {_q(c)} AS v, MIN({_q(date_col)}) AS first_seen, MAX({_q(date_col)}) AS last_seen, COUNT(*) AS n "
            f"FROM {table} WHERE {_q(date_col)} IS NOT NULL AND {_q(c)} IS NOT NULL GROUP BY 1"
        ).df()
        if len(df) > 40 or len(df) < 2:
            continue
        for a in df.itertuples():
            for b in df.itertuples():
                if a.v != b.v and a.last_seen < b.first_seen and _similar_names(a.v, b.v):
                    out.append(Issue(
                        "renamed_value", "medium", table,
                        f"{table}.{c}: '{a.v}' stops on {a.last_seen.date()} and '{b.v}' starts on {b.first_seen.date()} — "
                        f"probably the same thing renamed.",
                        int(a.n + b.n), c,
                        f"SELECT {_q(c)}, MIN({_q(date_col)}), MAX({_q(date_col)}) FROM {table} GROUP BY 1",
                        {"old": a.v, "new": b.v},
                    ))
    return out


# --------------------------------------------------------------------------- document checks
_POLARITY = [(r"\bexclud\w*|\bnet of\b|\bmust be excluded\b", "-"), (r"\binclud\w*|\bstay in\b", "+")]


def _sentences(text: str) -> list[str]:
    text = re.sub(r"[*_`]", "", text)
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+|\n(?=\s*(?:\d+\.|-|#))", text) if s.strip()]


def check_term_clash(pack: DomainPack) -> list[Issue]:
    docs = [(d, (pack.dir / d["file"]).read_text()) for d in pack.documents if (pack.dir / d["file"]).exists()]
    out = []
    seen = set()
    for kt in pack.key_terms:
        stances = {}
        for d, text in docs:
            for s in _sentences(text):
                low = s.lower()
                if not any(re.search(r"(?<![a-z])" + re.escape(syn.lower()) + r"(?![a-z])", low) for syn in kt["synonyms"]):
                    continue
                for pat, pol in _POLARITY:
                    m = re.search(pat, low)
                    if not m:
                        continue
                    obj = re.findall(r"[a-z]+", low[m.end():])
                    obj = next((w for w in obj if w not in ("the", "a", "all", "any", "of")), None)
                    if obj:
                        stances.setdefault(obj, {}).setdefault(pol, []).append((d["id"], s))
                    break
        for obj, pols in stances.items():
            if "+" in pols and "-" in pols:
                inc, exc = pols["+"][0], pols["-"][0]
                if inc[0] == exc[0] or (exc[0], inc[0], obj) in seen:
                    continue
                seen.add((exc[0], inc[0], obj))
                out.append(Issue(
                    "term_clash", "high", f"{exc[0]} vs {inc[0]}",
                    f"'{kt['term']}': {exc[0]} excludes {obj}, {inc[0]} includes it.",
                    2, kt["term"], None,
                    {"term": kt["term"], "object": obj, "excludes": {"doc": exc[0], "text": exc[1]},
                     "includes": {"doc": inc[0], "text": inc[1]}},
                ))
    return out


# --------------------------------------------------------------------------- report
def run_all(pack: DomainPack, db_path: Path | None = None) -> list[Issue]:
    cfg = pack.messiness or {}
    as_of = cfg.get("as_of") or date.today()
    con = duckdb.connect(str(db_path or pack.db_path()), read_only=True)
    issues: list[Issue] = []
    try:
        for t in _tables(con):
            issues += check_duplicates(con, t)
            issues += check_versioned_rows(con, t)
            issues += check_unit_mix(con, t, cfg.get("group_columns", []))
            issues += check_nulls(con, t)
        for fc in cfg.get("freshness", []):
            issues += check_stale_status(con, fc, as_of)
        for t, dc in (cfg.get("rename_date_columns") or {}).items():
            issues += check_renamed_values(con, t, dc)
    finally:
        con.close()
    issues += check_term_clash(pack)
    issues.sort(key=lambda i: (SEVERITY_ORDER[i.severity], i.check, i.source))
    return issues


def summary(issues: list[Issue]) -> pd.DataFrame:
    if not issues:
        return pd.DataFrame(columns=["check", "high", "medium", "low"])
    df = pd.DataFrame([{"check": i.check, "severity": i.severity} for i in issues])
    pt = df.pivot_table(index="check", columns="severity", aggfunc="size", fill_value=0)
    for s in SEVERITY_ORDER:
        if s not in pt.columns:
            pt[s] = 0
    return pt[list(SEVERITY_ORDER)].reset_index()
