"""Step 2 - Connect sources and see what's inside.

Sources are exposed through a small MCP-style connector: every source is a
resource with a URI (``duckdb://<table>`` or ``file://<path>``) that can be
listed and read. A real MCP server is a stretch goal; the interface matches
the list/read resource shape so swapping one in is mechanical.

Coverage: for each source, which priority terms from the intent profile it
mentions (by term synonyms), and which terms no source covers at all.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from functools import cached_property
from pathlib import Path

import duckdb
import pandas as pd

from context_db.intent import DomainPack, _phrase_hits

KIND_ICONS = {"table": "🗄️", "document": "📄", "wiki": "💬", "metrics_yaml": "📐"}


@dataclass
class Source:
    uri: str
    name: str
    kind: str  # table | document | wiki | metrics_yaml
    owner: str
    connector: str = "mcp"
    path: Path | None = None
    table: str | None = None
    doc_id: str | None = None

    @property
    def icon(self) -> str:
        return KIND_ICONS.get(self.kind, "•")


class MCPConnector:
    """list_resources / read_resource over the domain's DuckDB tables and document folder."""

    def __init__(self, pack: DomainPack, db_path: Path | None = None):
        self.pack = pack
        self.db_path = db_path or pack.db_path()

    def _con(self):
        return duckdb.connect(str(self.db_path), read_only=True)

    def list_resources(self) -> list[Source]:
        out = []
        if self.db_path and self.db_path.exists():
            with self._con() as con:
                for (t,) in con.execute("SELECT table_name FROM information_schema.tables ORDER BY 1").fetchall():
                    out.append(Source(uri=f"duckdb://{t}", name=t, kind="table", owner="Data Platform", table=t))
        for d in self.pack.documents:
            kind = {"wiki": "wiki", "metrics_yaml": "metrics_yaml"}.get(d.get("kind"), "document")
            p = self.pack.dir / d["file"]
            out.append(Source(uri=f"file://{d['file']}", name=d["title"], kind=kind, owner=d.get("owner", "?"), path=p, doc_id=d["id"]))
        return out

    def read_resource(self, src: Source, limit: int = 10) -> pd.DataFrame | str:
        if src.kind == "table":
            with self._con() as con:
                return con.execute(f'SELECT * FROM "{src.table}" LIMIT {int(limit)}').df()
        return src.path.read_text()

    def table_profile(self, table: str) -> dict:
        with self._con() as con:
            n = con.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()[0]
            cols = con.execute(
                "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = ? ORDER BY ordinal_position", [table]
            ).fetchall()
        return {"rows": n, "columns": [{"name": c, "type": t} for c, t in cols]}

    def searchable_text(self, src: Source) -> str:
        """What a source 'says': for tables, the name, columns and low-cardinality values."""
        if src.kind != "table":
            return src.path.read_text()
        parts = [src.table.replace("_", " ")]
        with self._con() as con:
            cols = con.execute(
                "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = ?", [src.table]
            ).fetchall()
            for c, t in cols:
                parts.append(c.replace("_", " "))
                if t == "VARCHAR":
                    vals = con.execute(f'SELECT DISTINCT "{c}" FROM "{src.table}" WHERE "{c}" IS NOT NULL LIMIT 31').fetchall()
                    if len(vals) <= 30:
                        parts.extend(str(v[0]) for v in vals)
        return " \n".join(parts)


# --------------------------------------------------------------------------- coverage
def term_synonyms(pack: DomainPack, term: str) -> list[str]:
    kt = next((t for t in pack.key_terms if t["term"] == term), None)
    syn = list((kt or {}).get("synonyms", []))
    return syn + [term.lower()]


@dataclass
class Coverage:
    source: Source
    covered: list[str]
    missing: list[str]

    @property
    def pct(self) -> float:
        total = len(self.covered) + len(self.missing)
        return round(len(self.covered) / total, 3) if total else 0.0


class CoverageReport:
    def __init__(self, connector: MCPConnector, terms: list[str]):
        self.connector = connector
        self.terms = terms

    @cached_property
    def per_source(self) -> list[Coverage]:
        out = []
        for src in self.connector.list_resources():
            text = self.connector.searchable_text(src)
            cov = [t for t in self.terms if _phrase_hits(text, term_synonyms(self.connector.pack, t))]
            out.append(Coverage(src, cov, [t for t in self.terms if t not in cov]))
        return out

    def uncovered_terms(self) -> list[str]:
        covered = {t for c in self.per_source for t in c.covered}
        return [t for t in self.terms if t not in covered]

    def matrix(self) -> pd.DataFrame:
        rows = {c.source.name: {t: int(t in c.covered) for t in self.terms} for c in self.per_source}
        return pd.DataFrame(rows).T[self.terms] if rows else pd.DataFrame()


def default_terms(pack: DomainPack) -> list[str]:
    order = {"high": 0, "medium": 1, "low": 2}
    return [t["term"] for t in sorted(pack.key_terms, key=lambda t: order.get(t.get("priority"), 3))]


def snippet_for(text: str, phrases: list[str], width: int = 120) -> str | None:
    low = text.lower()
    for p in phrases:
        m = re.search(r"(?<![a-z0-9])" + re.escape(p.lower()) + r"(?![a-z0-9])", low)
        if m:
            a, b = max(0, m.start() - width // 2), min(len(text), m.end() + width // 2)
            return ("…" if a else "") + text[a:b].replace("\n", " ") + ("…" if b < len(text) else "")
    return None
